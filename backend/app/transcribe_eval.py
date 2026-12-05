"""FR-60: the 10-clip Amharic voice test. Which free model writes down Amharic speech best?

Put clips in one folder, each with what was really said next to it:
`01.webm` + `01.txt`, `02.m4a` + `02.txt` … Record them on a phone, ten different people or
topics if you can, 10–60 seconds each, with a few English or tech words mixed in like real
check-ins. Then:

    python -m app.dev transcribe-eval samples/private/voice

Each clip goes to Gemini and to Whisper alone (no fallback), and the report gives each one's
character error rate (CER: lower is better) and word error rate (WER). The clips and the
report stay on your machine; nothing is saved by the app.
"""

import re
import time
import unicodedata
from dataclasses import dataclass
from pathlib import Path

AUDIO = {".webm": "audio/webm", ".ogg": "audio/ogg", ".m4a": "audio/mp4", ".mp4": "audio/mp4",
         ".mp3": "audio/mpeg", ".wav": "audio/wav"}  # fmt: skip
CANDIDATES = ("google", "groq")


def _norm(text: str) -> str:
    """Compare words, not punctuation or spacing: both Ethiopic (።፣) and Latin marks go."""
    text = unicodedata.normalize("NFC", text).lower()
    text = re.sub(r"[\W_]+", " ", text, flags=re.UNICODE)
    return " ".join(text.split())


def _distance(a: list, b: list) -> int:
    """Edits (insert, delete, replace) to turn a into b: Levenshtein."""
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        prev, row[0] = row[0], i
        for j, y in enumerate(b, 1):
            prev, row[j] = row[j], min(row[j] + 1, row[j - 1] + 1, prev + (x != y))
    return row[-1]


def cer(truth: str, heard: str) -> float:
    t, h = list(_norm(truth).replace(" ", "")), list(_norm(heard).replace(" ", ""))
    return _distance(t, h) / max(len(t), 1)


def wer(truth: str, heard: str) -> float:
    t, h = _norm(truth).split(), _norm(heard).split()
    return _distance(t, h) / max(len(t), 1)


@dataclass(frozen=True)
class Result:
    clip: str
    provider: str
    text: str
    cer: float
    wer: float
    seconds: float


def clips(folder: Path) -> list[tuple[Path, str, str]]:
    """(audio, its type, what was really said), for every clip with a .txt next to it."""
    out = []
    for f in sorted(folder.iterdir()):
        truth = f.with_suffix(".txt")
        if f.suffix.lower() in AUDIO and truth.exists():
            out.append((f, AUDIO[f.suffix.lower()], truth.read_text().strip()))
    return out


def run(folder: Path, client, pause: float = 4.0) -> list[Result]:
    results = []
    for path, mime, truth in clips(folder):
        audio = path.read_bytes()
        for provider in CANDIDATES:
            started = time.monotonic()
            try:
                text = client.transcribe(audio, mime, amharic=True, only=provider).text
            except Exception as e:  # one failed clip mustn't stop the test
                text = f"(failed: {type(e).__name__})"
            took = time.monotonic() - started
            results.append(Result(path.name, provider, text, cer(truth, text), wer(truth, text),
                                  took))  # fmt: skip
            time.sleep(pause)  # free tiers: stay under the per-minute limits
    return results


def report(results: list[Result]) -> str:
    lines = ["# Amharic voice test (FR-60)", "", "| Model | Clips | CER | WER | Seconds |",
             "|---|---|---|---|---|"]  # fmt: skip
    for provider in CANDIDATES:
        mine = [r for r in results if r.provider == provider]
        if mine:
            n = len(mine)
            lines.append(
                f"| {provider} | {n} | {sum(r.cer for r in mine) / n:.1%} "
                f"| {sum(r.wer for r in mine) / n:.1%} | {sum(r.seconds for r in mine) / n:.1f} |"
            )
    lines += ["", "Lower is better. CER counts wrong letters, WER wrong words.", "", "## Each clip"]
    for r in results:
        lines.append(f"- **{r.clip}**, {r.provider}: CER {r.cer:.0%}, WER {r.wer:.0%}: {r.text}")
    return "\n".join(lines) + "\n"
