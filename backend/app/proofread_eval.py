"""Before/after check for "fix mistakes after I edit" (6 Dec 2026): the ten test topics, each
with typing mistakes put in on purpose, sent through the proofread prompt.

    python -m app.dev proofread-eval [--platform telegram]

"Before" is the text as typed (no check ran); "after" is what Save edit would store. A topic
passes when the fix brings back the original words exactly and keeps every hashtag, number and
link. Nothing is saved and no personal posts are read. Reports go to backend/evals/out/.
"""

import json
import time
from datetime import UTC, datetime
from pathlib import Path

from app.ai.client import AIClient, AIUnavailable, default_client
from app.evals import OUT, TOPICS
from app.services.drafting import clean_output
from app.services.proofreading import CLEAN, proofread_prompt, safe_fix


def with_typos(text: str) -> str:
    """Two swapped letters in the two longest plain words, and a double space."""
    words = text.split(" ")
    plain = sorted(
        (i for i, w in enumerate(words) if w.isalpha() and len(w) > 4 and w[2] != w[3]),
        key=lambda i: -len(words[i]),
    )[:2]
    for i in plain:
        w = words[i]
        words[i] = w[:2] + w[3] + w[2] + w[4:]
    return " ".join(words).replace(" ", "  ", 1)


def run_proofread_eval(
    platform: str = "telegram", ai: AIClient | None = None, out_dir: Path = OUT, pause: float = 0
) -> Path:
    topics = json.loads(TOPICS.read_text(encoding="utf-8"))["topics"]
    ai = ai or default_client()
    stamp = datetime.now(UTC).strftime("%Y-%m-%d-%H%M")
    lines, exact, kept_rules, total = [], 0, 0, 0
    for t in topics:
        original = t["topic"]
        typed = with_typos(original)
        time.sleep(pause)  # the free tiers allow a few calls a minute
        try:
            fixed = clean_output(ai.generate(proofread_prompt(platform, typed), "proofread").text)
        except AIUnavailable as e:
            lines += [f"## {t['id']}", f"not run: {e}", ""]
            continue
        total += 1
        if fixed.upper().rstrip(".") == CLEAN:
            fixed = typed
        safe = safe_fix(typed, fixed)
        kept_rules += safe
        exact += safe and fixed == original
        verdict = (
            "✅ back to the original"
            if safe and fixed == original
            else "🟡 safe, not exact"
            if safe
            else "❌ broke a rule: the app would keep the typed words"
        )
        lines += [
            f"## {t['id']} · {verdict}",
            f"- before (typed): {typed}",
            f"- after (fixed): {fixed}",
            "",
        ]
    head = [
        f"# Proofread eval · {platform} · {stamp} UTC",
        "",
        f"**{exact}/{total} back to the original exactly · {kept_rules}/{total} kept every rule**",
        "",
    ]
    out_dir.mkdir(parents=True, exist_ok=True)
    path = out_dir / f"{stamp}-proofread.md"
    path.write_text("\n".join(head + lines), encoding="utf-8")
    return path
