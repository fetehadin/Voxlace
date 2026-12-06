"""Fix mistakes after a hand edit (6 Dec 2026): Save edit sends the person's text through one
small AI call that fixes only spelling, grammar, punctuation and spacing. The saved version is
the corrected text; their exact words are kept beside it, so "Undo fixes" brings them back.

The prompt forbids rewording, and the code checks it too: a "fix" that changes a hashtag, an
@mention, a link, a number or the line breaks, or rewrites too much, is dropped and their
words are saved as typed ("kept"). At the daily limit or with the AI down, the edit is saved
as typed and the card says why.
"""

import re
import uuid
from dataclasses import dataclass
from difflib import SequenceMatcher
from pathlib import Path
from string import Template

from app.ai.client import AIClient, AIUnavailable, GenerationResult, default_client, for_user
from app.core.db import user_session
from app.models import Profile
from app.services.drafting import PLATFORM_NAMES, clean_output
from app.services.library import detail
from app.services.usage import LimitReached, check_drafts

TEMPLATE = Template((Path(__file__).parents[1] / "ai" / "prompts" / "proofread.md").read_text())
CLEAN = "NO MISTAKES"
MIN_SAME = 0.85  # a fix keeps at least this much of the text, character for character
TOKENS = re.compile(r"#\w+|@\w+|https?://\S+|\d+")


@dataclass(frozen=True)
class Proof:
    """What the check did: `text` is what to save; `status` is fixed, clean, kept, limit or
    busy. `prompt` and `result` are set when an AI call answered (rule 9: it is logged)."""

    text: str
    status: str
    prompt: str | None = None
    result: GenerationResult | None = None


def _tokens(text: str) -> list[str]:
    return sorted(TOKENS.findall(text))


def safe_fix(typed: str, fixed: str) -> bool:
    """A fix may only touch mistakes: the same hashtags, mentions, links and numbers, the
    same line breaks, and most of the text unchanged."""
    if _tokens(typed) != _tokens(fixed) or typed.count("\n") != fixed.count("\n"):
        return False
    return SequenceMatcher(None, typed, fixed, autojunk=False).ratio() >= MIN_SAME


def proofread_prompt(platform: str, text: str) -> str:
    return TEMPLATE.substitute(platform_name=PLATFORM_NAMES[platform], text=text)


def proofread_edit(
    user_id: uuid.UUID, draft_id: uuid.UUID, text: str, ai: AIClient | None = None
) -> Proof | None:
    """None when no check runs: the toggle is off, or the save won't make a new version."""
    typed = text.strip()
    current = detail(user_id, draft_id)
    if not typed or typed == current.text or current.draft.status not in ("draft", "approved"):
        return None
    with user_session(user_id) as s:
        profile = s.get(Profile, user_id)
        if profile is not None and not profile.fix_after_edit:
            return None
    try:
        own_only = check_drafts(user_id)
    except LimitReached:
        return Proof(typed, "limit")
    prompt = proofread_prompt(current.draft.platform, typed)
    client = for_user(ai or default_client(), user_id, allow_default=not own_only)  # FR-48
    try:
        result = client.generate(prompt, purpose="proofread")
    except AIUnavailable:
        return Proof(typed, "busy")
    fixed = clean_output(result.text)
    if not fixed or fixed.upper().rstrip(".") == CLEAN or fixed == typed:
        return Proof(typed, "clean", prompt, result)
    if not safe_fix(typed, fixed):
        return Proof(typed, "kept", prompt, result)
    return Proof(fixed, "fixed", prompt, result)
