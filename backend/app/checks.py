"""Checks on a generated draft: copied phrases (style, not sentences) and invented numbers
(FR-19: drafts state only given facts). Used by drafting (one rewrite) and the eval."""

import re

WORD = re.compile(r"[^\W_]+", re.UNICODE)
NUMBER = re.compile(r"\d+")
LIST_MARKER = re.compile(r"^\s*\d+[.)]\s", re.MULTILINE)  # "1. Start small" is not a fact
NOT_FACTS = re.compile(r"https?://\S+|[#@][^\W_][\w]*", re.UNICODE)  # links, #tags, @handles


def invented_numbers(draft: str, facts: str) -> list[str]:
    """Numbers in the draft that the facts don't contain."""
    given = set(NUMBER.findall(facts))
    found = NUMBER.findall(NOT_FACTS.sub(" ", LIST_MARKER.sub("", draft)))
    return sorted({n for n in found if n not in given}, key=int)


def shared_run(draft: str, example: str) -> list[str]:
    """The longest run of consecutive words that appears in both texts (case-insensitive)."""
    a, b = WORD.findall(draft.lower()), WORD.findall(example.lower())
    best_len, best_end, prev = 0, 0, [0] * (len(b) + 1)
    for i in range(1, len(a) + 1):
        cur = [0] * (len(b) + 1)
        for j in range(1, len(b) + 1):
            if a[i - 1] == b[j - 1]:
                cur[j] = prev[j - 1] + 1
                if cur[j] > best_len:
                    best_len, best_end = cur[j], i
        prev = cur
    return a[best_end - best_len : best_end]


def longest_shared_run(draft: str, example: str) -> int:
    return len(shared_run(draft, example))


def longest_copy(draft: str, examples: list[str]) -> list[str]:
    """The longest copied run across all examples (empty when nothing is shared)."""
    return max((shared_run(draft, e) for e in examples), key=len, default=[])


# ---- made-up names (FR-18 summary card, FR-62 drafts) ---------------------------------------

# A word, with the joiners tech names use: Node.js, C++, C#, gpt-4, CI/CD.
TOKEN = re.compile(r"[A-Za-z][A-Za-z0-9]*(?:[.+#/-][A-Za-z0-9+#]*)*")
SENTENCE = re.compile(r"[.!?:;](?=\s|$)\s*|\n\s*|\s[–—-]\s+")
# Capitalised words that aren't names of things: days, months, platforms, everyday acronyms.
EVERYDAY = set(
    """
    i i'm i've i'll monday tuesday wednesday thursday friday saturday sunday january february
    march april may june july august september october november december x linkedin telegram
    ai api apis ui ux ceo cto pm faq ok okay q&a diy
    the a an and or but of in on at to for from by with my our your their this that these
    """.split()
)


def _looks_named(token: str, first: bool) -> bool:
    if token.lower() in EVERYDAY:
        return False
    if re.search(r"[0-9.+#/]", token) or re.search(r"[a-z][A-Z]", token):
        return True  # tech-shaped: next.js, gpt-4, C++, camelCase
    return token[0].isupper() and not first


def new_names(text: str, facts: str) -> list[str]:
    """Names in `text` that `facts` never gave: capitalised words mid-sentence (joined when
    they follow each other, "React Native") and tech-shaped words. Free and rule-based; any
    case matches a given name. Other scripts are left alone. Links, #hashtags and @handles
    are not names of things: #SoftwareEngineering is a tag, not a made-up fact."""
    text = NOT_FACTS.sub(" ", text)
    given = {w.lower() for w in TOKEN.findall(facts)} | {w.lower() for w in WORD.findall(facts)}
    found: list[str] = []
    for part in SENTENCE.split(text):
        run: list[str] = []
        for i, m in enumerate(TOKEN.finditer(part)):
            token = m.group(0).rstrip(".-/")
            named = token and _looks_named(token, first=i == 0)
            if named and token.lower() not in given:
                run.append(token)
                continue
            if run:
                found.append(" ".join(run))
                run = []
        if run:
            found.append(" ".join(run))
    return sorted(dict.fromkeys(found), key=str.lower)


LEAK_MIN = 5  # letters: shorter words are too often everyday ones


def leaked_names(text: str, facts: str, examples: list[str]) -> list[str]:
    """Names from the example posts that turned up in the draft but aren't in the facts: the
    example's project or employer written into today's post. Caught in any position or case,
    since the model may start a sentence with it or lowercase it."""
    named = {
        token.lower()
        for example in examples
        for part in SENTENCE.split(example)
        for i, m in enumerate(TOKEN.finditer(part))
        if len(token := m.group(0).rstrip(".-/")) >= LEAK_MIN and _looks_named(token, i == 0)
    }
    given = {w.lower() for w in TOKEN.findall(facts)} | {w.lower() for w in WORD.findall(facts)}
    found = [
        token
        for m in TOKEN.finditer(text)
        if (token := m.group(0).rstrip(".-/")).lower() in named and token.lower() not in given
    ]
    return list(dict.fromkeys(found))


def made_up_names(text: str, facts: str, examples: list[str] = ()) -> list[str]:
    """FR-62: every name in a draft that the facts never gave, new or leaked from an example,
    each once (a leaked word already inside a new name like "Acme Cloud" isn't repeated)."""
    names = new_names(text, facts)
    inside = {w.lower() for n in names for w in n.split()}
    names += [w for w in leaked_names(text, facts, list(examples)) if w.lower() not in inside]
    return sorted(dict.fromkeys(names), key=str.lower)
