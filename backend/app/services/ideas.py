"""Idea starters (FR-61, ADR 0004): one tap, one post from general knowledge with the writer's
take: a quote, a fact, a resource, a tip, or a starter in their own words.

These are the one kind of post that may state what the user didn't tell us (rule 10 as changed
by ADR 0004). So the prompt asks for known, checkable things only, a quote's author only when
certain, and a source line we keep so no source is used twice. Every link is opened before the
user sees it; a dead one is removed and the chat says so. The chat also says "Edit it so it
sounds like you" and reminds them to check the source and the author.
"""

import re
import uuid
from dataclasses import dataclass
from pathlib import Path
from string import Template

from app.ai.client import AIClient, AIUnavailable, EmbeddingUnavailable, default_client, for_user
from app.core.db import user_session
from app.models import DraftMessage, PlatformProfile, Profile, Thread
from app.services.drafting import (
    COUNTING_NOTES,
    PLATFORM_NAMES,
    DraftError,
    _check_limit,
    clean_output,
    save_draft,
    who_is_writing,
)
from app.services.links import remove_dead
from app.services.profile import get_profile
from app.services.voice import voice_card

TEMPLATE = Template((Path(__file__).parents[1] / "ai" / "prompts" / "idea.md").read_text())

# key: (the chip, what the AI is asked for)
STARTERS: dict[str, tuple[str, str]] = {
    "quote": ("Quote", "One real quote that speaks to their field and their readers, then their "
              "take: what it means for their work."),
    "fact": ("Fact", "One true, checkable fact about their field that their readers may not "
             "know, with where it comes from, then their take."),
    "resource": ("Resource", "One real, useful resource for their readers: a book, course, "
                 "tool, article or talk, with its author or maker, then why they recommend it."),
    "tip": ("Tip", "One practical tip from their field their readers can use today, then a line "
            "on why it works."),
    "myth": ("Myth", "One common myth in their field, what's actually true, then their take."),
    "book": ("Book", "One well-known book worth reading for their readers, with its author, "
             "then what they'd take from it."),
    "tool": ("Tool", "One real tool their readers would find useful, with what it does, then "
             "how they'd use it."),
    "question": ("Question", "One open question for their readers about their field, with a "
                 "line of context, inviting answers."),
}  # fmt: skip
DEFAULT = ["quote", "fact", "resource", "tip"]
# Guests have no profile: life quotes and general facts (FR-47).
GUEST = {
    "quote": "One real, well-known quote about life, work or learning, then a short, warm take.",
    "fact": "One true, surprising general-knowledge fact, with where it comes from, then a short "
    "take.",
}
MAX_CUSTOM = 2
CUSTOM_MAX_CHARS = 120
KEEP_SOURCES = 100
SOURCE = re.compile(r"^\s*SOURCE:\s*(.*)$", re.I | re.M)

WROTE = "I wrote your take for you. Edit it so it sounds like you."
CHECK = {
    "quote": "Check who said the quote before you post it.",
    "fact": "Check the source of the fact before you post it.",
    "resource": "Check the resource and its link before you post it.",
}
CHECK_ANY = "Check the source and the author before you post it."


@dataclass(frozen=True)
class Starter:
    key: str  # "quote" … or "custom:0", "custom:1"
    label: str
    ask: str


def starters_for(profile: Profile) -> list[Starter]:
    """The chips under the box: their 4 built-ins, then their own (up to 2)."""
    picked = [k for k in (profile.idea_starters or DEFAULT) if k in STARTERS][:4]
    out = [Starter(k, STARTERS[k][0], STARTERS[k][1]) for k in picked]
    for i, own in enumerate((profile.custom_starters or [])[:MAX_CUSTOM]):
        out.append(Starter(f"custom:{i}", own, f"Something on this, in their words: {own}"))
    return out


def find(profile: Profile, key: str) -> Starter:
    if key in STARTERS:  # any built-in may be asked for, picked or not
        return Starter(key, STARTERS[key][0], STARTERS[key][1])
    for s in starters_for(profile):
        if s.key == key:
            return s
    raise DraftError("unknown_starter", "That idea starter doesn't exist.")


def split_source(text: str) -> tuple[str, str | None]:
    """The post without its SOURCE line, and the source ("none" counts as no source)."""
    found = SOURCE.findall(text)
    post = SOURCE.sub("", text).strip()
    source = found[-1].strip().strip('"“”') if found else ""
    return post, (source if source and source.lower() not in ("none", "n/a", "-") else None)


def idea_prompt(
    rules: PlatformProfile, ask: str, who: str, voice: str, used: list[str], language: str
) -> str:
    name = PLATFORM_NAMES[rules.platform]
    return TEMPLATE.substitute(
        platform=name,
        starter=ask,
        who=who or "Someone sharing ideas with a general audience.",
        voice=voice.strip() or "(no voice card yet: write plainly and warmly)",
        used="; ".join(used[-40:]) or "(none yet)",
        limit=rules.char_limit,
        counting=COUNTING_NOTES.get(rules.counting_rule, rules.counting_rule),
        tone=rules.tone_notes,
        structure=rules.structure_notes,
        language=f"Write it in {language}." if language and language != "auto" else
        "Write it in the language they usually post in.",
    )  # fmt: skip


def _who(p: Profile) -> str:
    who = who_is_writing(p.discipline, p.audience_kind, p.main_goal, p.audiences)
    extra = [f"Topics they post about: {p.topics.strip()}" if p.topics.strip() else "",
             f"Their readers: {p.audience.strip()}" if p.audience.strip() else ""]  # fmt: skip
    return "\n".join([who, *[e for e in extra if e]]).strip()


def write(
    user_id: uuid.UUID, starter: str, platforms: list[str], ai: AIClient | None = None
) -> tuple[uuid.UUID, list[tuple[str, str, str]]]:
    """One tap: a new chat with one idea draft per platform. Returns the chat and each
    platform that failed as (platform, code, message)."""
    profile = get_profile(user_id)
    chosen = find(profile, starter)
    platforms = [p for p in dict.fromkeys(platforms) if p in PLATFORM_NAMES]
    if not platforms:
        raise DraftError("unsupported_platform", "Pick X, LinkedIn or Telegram.")
    own_only = _check_limit(user_id)
    ai = for_user(ai or default_client(), user_id, allow_default=not own_only)
    with user_session(user_id) as s:
        thread = Thread(user_id=user_id, title=chosen.label if starter.startswith("custom")
                        else f"{chosen.label}, with my take")  # fmt: skip
        s.add(thread)
        s.flush()
        thread_id, title = thread.id, thread.title
        s.add(DraftMessage(user_id=user_id, thread_id=thread_id, role="user", text=title))

    failures, removed, used = [], [], list(profile.idea_sources or [])
    for platform in platforms:
        with user_session(user_id) as s:
            rules = s.get(PlatformProfile, platform)
            s.expunge(rules)
        prompt = idea_prompt(rules, chosen.ask, _who(profile), voice_card(user_id, platform),
                             used, profile.language)  # fmt: skip
        try:
            result = ai.generate(prompt, purpose="idea")
        except (AIUnavailable, EmbeddingUnavailable):
            failures.append((platform, "ai_unavailable", "The AI is busy. Try again in a minute."))
            continue
        text, source = split_source(clean_output(result.text))
        text, dead = remove_dead(text)
        if not text:
            failures.append((platform, "ai_unavailable", "The AI is busy. Try again in a minute."))
            continue
        removed += [d for d in dead if d not in removed]
        if source and source not in used:
            used.append(source)
        save_draft(user_id, platform, title, text, prompt, result, thread_id=thread_id)

    notes = [WROTE, CHECK.get(starter, CHECK_ANY)]
    if removed:
        notes.append("I removed a link that didn't open: " + ", ".join(removed))
    with user_session(user_id) as s:
        s.get(Profile, user_id).idea_sources = used[-KEEP_SOURCES:]
        if len(failures) < len(platforms):
            s.add(DraftMessage(user_id=user_id, thread_id=thread_id, role="assistant",
                               text=" ".join(notes)))  # fmt: skip
    return thread_id, failures
