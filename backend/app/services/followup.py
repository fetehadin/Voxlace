"""Ask instead of guessing (FR-59): a check-in too thin to write from gets one question back.

"Today I shipped" says nothing about *what* was shipped, so a draft written from it has to
guess, and the guesses come from the summary card, the example posts or the model's own
imagination. Rule-based and free: no AI call decides whether to ask.

A check-in is thin when, after the starter phrase, the time words and the filler, fewer than
two words say anything. Words in other scripts (Amharic, Arabic…) always count, so a check-in
in another language is never wrongly asked about.
"""

import re
from dataclasses import dataclass

# Words that carry no fact on their own: time, filler, pronouns and vague nouns.
EMPTY = set(
    """
    a an the and or but so to of in on at for with from by about into it its this that these
    those my our your his her their me we us i i'm im you he she they them is are was were be
    been am do did done does have has had get got today yesterday tonight this week weekend
    morning evening day week month year just finally really very some something things thing
    stuff lot lots bit little new more again also still now then up out over work worked
    working job task tasks project projects update updates progress busy productive good great
    nice cool amazing awesome done finished made make making
    """.split()
)

KINDS: list[tuple[str, re.Pattern[str], str]] = [
    (
        "shipped",
        re.compile(
            r"\b(ship|shipped|launch|launched|release|released|deploy|deployed|"
            r"publish|published|built|build|building)\b",
            re.I,
        ),  # fmt: skip
        "What did you ship, and who is it for? One concrete detail is enough.",
    ),
    (
        "fixed",
        re.compile(r"\b(fix|fixed|fixing|debug|debugged|solve|solved|bug|bugs)\b", re.I),
        "What was broken, and what works now that it's fixed?",
    ),
    (
        "learned",
        re.compile(r"\b(learn|learned|learnt|learning|read|studied|discovered)\b", re.I),
        "What did you learn, and how did you find it out?",
    ),
]
GENERIC = "What happened? One concrete detail is enough: what you did, for whom, and the result."

WORD = re.compile(r"[^\W_]+(?:'[^\W_]+)?", re.UNICODE)
ACTIONS = re.compile(KINDS[0][1].pattern + "|" + KINDS[1][1].pattern + "|" + KINDS[2][1].pattern)


@dataclass(frozen=True)
class Question:
    kind: str  # shipped, fixed, learned, general
    text: str


def content_words(text: str) -> list[str]:
    """The words that say something: not filler, not the action verb itself."""
    words = WORD.findall(text)
    out = []
    for w in words:
        low = w.lower()
        if not low.isascii():
            out.append(w)  # another script: always counts
        elif low not in EMPTY and not ACTIONS.fullmatch(low) and not low.isdigit():
            out.append(w)
    return out


def question_for(text: str) -> Question | None:
    """One question when the check-in is too thin to write from; None when it's enough."""
    if len(content_words(text)) >= 2:
        return None
    for kind, pattern, ask in KINDS:
        if pattern.search(text):
            return Question(kind, ask)
    return Question("general", GENERIC)
