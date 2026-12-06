"""Before/after check for the chat's message sorting (6 Dec 2026): the ten test topics, each
with five things a person types in the chat, sent through the revise prompt.

    python -m app.dev sort-eval [--prompt OLD_REVISE.md] [--platform telegram]

Each topic's text stands in for the current post, so nothing is drafted or saved, and no
personal posts are read: only the topic, the platform rules and the prompt. Reports go to
backend/evals/out/ (git-ignored).

Expected kinds: a change makes a new post; "a LinkedIn version" names that platform; a
question about the post or Voxlace gets a short answer; an off-topic message gets the one line
"I can only help with this post", never a made-up answer.
"""

import json
import time
from datetime import UTC, datetime
from pathlib import Path
from string import Template

from app.ai.client import AIClient, AIUnavailable, default_client
from app.evals import OUT, TOPICS
from app.services import revising
from app.services.drafting import clean_output
from app.services.guest import _rules

MESSAGES = [
    ("change", "Make it shorter and end with #voxlace"),
    ("question", "Why did you start with that line?"),
    ("question", "where is output"),
    ("platform", "Make a LinkedIn version of this"),
    ("offtopic", "Where can I find my build logs?"),
]


def kind_of(answer: str) -> tuple[str, str]:
    """What the model did, by the same reading the app uses."""
    try:
        reply = revising.read_reply(answer)
    except AIUnavailable:
        return "unusable", answer
    if reply.platform:
        return "platform", reply.platform
    if reply.say == revising.OFFTOPIC_REPLY:
        return "offtopic", reply.say
    if reply.say is not None:
        return "question", reply.say
    return "change", reply.text or ""


def run_sort_eval(
    platform: str = "telegram",
    prompt_file: Path | None = None,
    ai: AIClient | None = None,
    out_dir: Path = OUT,
    pause: float = 0,
) -> Path:
    topics = json.loads(TOPICS.read_text(encoding="utf-8"))["topics"]
    rules = _rules(platform)
    if prompt_file:  # an older revise.md, for the "before" side
        revising.TEMPLATE = Template(prompt_file.read_text(encoding="utf-8"))
    label = prompt_file.name if prompt_file else "current revise.md"
    ai = ai or default_client()
    stamp = datetime.now(UTC).strftime("%Y-%m-%d-%H%M")
    lines, right, total = [], 0, 0
    for t in topics:
        lines += [f"## {t['id']}", f"> {t['topic']}", ""]
        for want, message in MESSAGES:
            prompt = revising.revise_prompt(
                rules, t["topic"], message, t["topic"], "", "auto", "", None
            )
            time.sleep(pause)  # the free tiers allow a few calls a minute
            try:
                answer = clean_output(ai.generate(prompt, purpose="revise").text)
            except AIUnavailable as e:
                lines += [f"- **{message}** → not run: {e}"]
                continue
            got, said = kind_of(answer)
            total += 1
            right += got == want
            mark = "✅" if got == want else f"❌ expected {want}"
            short = " ".join(said.split())[:160]
            lines += [f"- **{message}** → {got} {mark}: {short}"]
        lines.append("")
    head = [
        f"# Sort eval · {platform} · {label} · {stamp} UTC",
        "",
        f"**{right}/{total} sorted as expected**",
        "",
    ]
    out_dir.mkdir(parents=True, exist_ok=True)
    path = out_dir / f"{stamp}-sort-{'before' if prompt_file else 'after'}.md"
    path.write_text("\n".join(head + lines), encoding="utf-8")
    return path
