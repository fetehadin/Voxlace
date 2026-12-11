"""Cut what a draft made up (rule 10, 7 Dec 2026). The draft prompt says "use only these
facts", but models still pad a one-line check-in with work the person never did ("Profiled the
page, added caching, bounce rate dropped"). The number and name checks can't see that, so one
small AI call reads the facts and the draft and sends back the post with every made-up part
cut, or "NOTHING ADDED".

The code checks the answer too: a "fixed" post may only be shorter, with no number or name
the draft and the facts didn't already have. Anything else, or the AI being down, keeps the
draft as written.
"""

import re
from dataclasses import dataclass
from pathlib import Path
from string import Template

from app.ai.client import AIClient, AIUnavailable, GenerationResult
from app.checks import invented_numbers
from app.services.drafting import PLATFORM_NAMES, clean_output

TEMPLATE = Template((Path(__file__).parents[1] / "ai" / "prompts" / "facts_check.md").read_text())
CLEAN = "NOTHING ADDED"
MIN_LEFT = 20  # characters: a "fix" that leaves almost nothing is a broken answer


@dataclass(frozen=True)
class Checked:
    """`text` is what to keep. `prompt` and `result` are set when the check cut something:
    they made the kept text, so they are what gets logged (rule 9)."""

    text: str
    cut: bool
    prompt: str | None = None
    result: GenerationResult | None = None


def facts_check_prompt(platform: str, facts: str, text: str) -> str:
    return TEMPLATE.substitute(platform_name=PLATFORM_NAMES[platform], facts=facts, text=text)


def safe_cut(draft: str, fixed: str, facts: str) -> bool:
    """A cut may only remove: shorter than the draft, enough left to post, and no number
    that neither the draft's facts nor the draft had."""
    if len(fixed) < MIN_LEFT or len(fixed) > len(draft):
        return False
    return not invented_numbers(fixed, f"{facts}\n{draft}")


# An @handle, a link or a [placeholder]: things a draft can only have from the facts.
_HANDLE = re.compile(r"(?<![\w.])@\w{2,}|(?:https?://|t\.me/)\S+|\[[^\]\n]{1,40}\]")
# What a line is when nothing but its sign-off was cut: dashes, "Follow", "Join" and the like.
_EMPTY_LINE = re.compile(
    r"^[\s\-–—•|:,.]*(?:(?:follow|join|subscribe|by)\b[\s:]*)?[\s\-–—•|:,.]*$", re.I
)


def drop_made_up_handles(text: str, facts: str) -> str:
    """Remove @handles, links and placeholders the facts never gave (critique F5, 7 Dec
    2026): Telegram drafts liked to sign off "— @mychannel". Code, not AI, so it always runs.
    A line left with nothing but a dash or "Follow" goes too."""
    known = facts.lower()
    out = []
    for line in text.splitlines():
        kept = _HANDLE.sub(lambda m: m[0] if m[0].lower() in known else "", line)
        if kept != line:
            kept = re.sub(r"[ \t]{2,}", " ", kept).rstrip(" \t-–—•|:,")
            if _EMPTY_LINE.match(kept):
                continue
        out.append(kept)
    return re.sub(r"\n{3,}", "\n\n", "\n".join(out)).strip()


def check_facts(ai: AIClient, platform: str, facts: str, text: str) -> Checked:
    """One AI call; never raises. The draft stays as written unless a safe cut comes back."""
    prompt = facts_check_prompt(platform, facts, text)
    try:
        result = ai.generate(prompt, purpose="facts_check", temperature=0.2)
    except AIUnavailable:
        return Checked(text, False)
    answer = clean_output(result.text)
    if not answer or answer.strip().strip(".").upper() == CLEAN:
        return Checked(text, False)
    if not safe_cut(text, answer, facts):
        return Checked(text, False)
    return Checked(answer, True, prompt, result)
