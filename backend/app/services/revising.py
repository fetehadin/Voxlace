"""The editor's chat: an instruction revises the current draft into a new version, or the
assistant asks a question instead of inventing a fact (FR-10, FR-40).

One AI call also sorts what the person wrote (6 Dec 2026): a change makes a new version; "a
Telegram version" makes a new draft for that platform (FR-40); a question about the post or
Voxlace gets a short answer and no version; anything else gets one line saying what the chat
is for, never a made-up answer.

A selected sentence scopes the change: the model rewrites only that part, and we put it back
into the post ourselves, so the rest of the text can't drift.
"""

import uuid
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from string import Template

from app.ai.client import AIClient, AIUnavailable, default_client, for_user
from app.core.db import user_session
from app.models import Draft, DraftMessage, PlatformProfile, PromptLog, Thread
from app.services.drafting import (
    COUNTING_NOTES,
    PLATFORM_NAMES,
    DraftError,
    _check_limit,
    _facts,
    clean_output,
)
from app.services.library import DraftDetail, add_version, detail
from app.services.profile import get_profile
from app.services.voice import voice_card

TEMPLATE = Template((Path(__file__).parents[1] / "ai" / "prompts" / "revise.md").read_text())
QUESTION = "QUESTION:"
ANSWER = "ANSWER:"
CHANGE = "CHANGE:"
NEW = "NEW:"
OFFTOPIC = "OFFTOPIC"
OFFTOPIC_REPLY = "I can only help with this post. Tell me what to change, or ask me about it."
PLATFORM_WORDS = {"x": "x", "twitter": "x", "linkedin": "linkedin", "telegram": "telegram"}


@dataclass(frozen=True)
class Reply:
    """What the model's answer means: a new text, words for the chat, or another platform."""

    text: str | None = None  # a change: the new post (or the new part, with a selection)
    say: str | None = None  # a question, an answer or the off-topic line: no new version
    platform: str | None = None  # "NEW: telegram": a draft for that platform


def read_reply(answer: str) -> Reply:
    """Sort the model's answer by its first word. An empty or bare marker means it gave
    nothing usable: AIUnavailable, so nothing is saved."""
    head = answer.upper()
    if head.startswith(CHANGE):  # the label is ours; the post starts after it
        answer, head = answer[len(CHANGE) :].strip(), head[len(CHANGE) :].strip()
    if not answer or head in (QUESTION, ANSWER, NEW):
        raise AIUnavailable("the model returned nothing")
    if head.rstrip(".").strip() == OFFTOPIC:
        return Reply(say=OFFTOPIC_REPLY)
    for marker in (QUESTION, ANSWER):
        if head.startswith(marker):
            return Reply(say=answer[len(marker) :].strip())
    if head.startswith(NEW):
        words = answer[len(NEW) :].split()
        word = words[0].strip(".,").lower() if words else ""
        if word in PLATFORM_WORDS:
            return Reply(platform=PLATFORM_WORDS[word])
        raise AIUnavailable("the model named no platform")
    return Reply(text=answer)


def revise_prompt(
    rules: PlatformProfile,
    current: str,
    instruction: str,
    topic: str,
    about: str,
    language: str,
    voice: str,
    selection: str | None,
) -> str:
    scope = ""
    what = "the whole revised post"
    if selection:
        scope = (
            f"\nChange ONLY this part of the post and keep its meaning in context:\n{selection}\n"
        )
        what = "the new version of that part, nothing else"
    return TEMPLATE.substitute(
        platform_name=PLATFORM_NAMES[rules.platform],
        voice=voice.strip() or "Keep the style of the current post.",
        facts=_facts(topic, about, language),
        current=current,
        instruction=instruction.strip(),
        scope=scope,
        char_limit=rules.char_limit,
        counting_note=COUNTING_NOTES.get(rules.counting_rule, rules.counting_rule),
        tone_notes=rules.tone_notes,
        structure_notes=rules.structure_notes,
        what=what,
    )


def revise(
    user_id: uuid.UUID,
    draft_id: uuid.UUID,
    instruction: str,
    selection: str | None = None,
    ai: AIClient | None = None,
) -> DraftDetail:
    if not instruction.strip():
        raise DraftError("missing_instruction", "Tell it what to change.")
    current = detail(user_id, draft_id)
    d = current.draft
    own_only = _check_limit(user_id)
    # Questions and other platforms work on any live post; only a change needs a draft (below).
    if d.status == "discarded":
        raise DraftError("not_editable", "Restore the draft before you change it.", 409)
    selection = (selection or "").strip() or None
    if selection and selection not in current.text:
        raise DraftError("selection_changed", "That text isn't in the draft any more.")

    with user_session(user_id) as s:
        rules = s.get(PlatformProfile, d.platform)
        s.expunge(rules)
    about = get_profile(user_id)
    prompt = revise_prompt(
        rules,
        current.text,
        instruction,
        d.topic,
        about.summary_card,
        about.language,
        voice_card(user_id, d.platform),
        selection,
    )
    ai = for_user(ai or default_client(), user_id, allow_default=not own_only)  # FR-48
    result = ai.generate(prompt, purpose="revise")  # outside any transaction
    reply = read_reply(clean_output(result.text))  # 503 if empty; nothing is saved

    if reply.platform == d.platform:
        reply = Reply(
            say=f"This is the {PLATFORM_NAMES[d.platform]} draft. Tell me what to change."
        )
    if reply.platform:
        from app.services.threads import convert  # threads imports this module

        convert(user_id, draft_id, reply.platform, ai=ai, ask=instruction.strip())
        return detail(user_id, draft_id)
    if reply.text is not None and d.status != "draft":
        # Only text the person approved goes out (rule 4): the app offers to move it back.
        if d.status == "published":
            raise DraftError("not_editable", "It's posted, so its text can't change.", 409)
        raise DraftError("not_editable", "Move it back to draft before you change the text.", 409)

    with user_session(user_id) as s:
        draft = s.get(Draft, draft_id)
        s.add(
            DraftMessage(
                user_id=user_id,
                thread_id=draft.thread_id,
                draft_id=draft_id,
                role="user",
                text=instruction.strip(),
            )
        )
        if draft.thread_id is not None:
            s.get(Thread, draft.thread_id).updated_at = datetime.now(UTC)
        s.flush()
        version = None
        if reply.say is not None:
            said = reply.say
        else:
            text = current.text.replace(selection, reply.text, 1) if selection else reply.text
            version = add_version(
                s, user_id, draft, text, instruction.strip(), result.model_version
            )
            said = f"v{len(current.versions) + 1}: {instruction.strip()}"
        s.add(
            DraftMessage(
                user_id=user_id,
                thread_id=draft.thread_id,
                draft_id=draft_id,
                role="assistant",
                text=said,
                draft_version_id=version.id if version else None,
                created_at=datetime.now(UTC),
            )
        )
        s.add(
            PromptLog(
                user_id=user_id,
                draft_id=draft_id,
                draft_version_id=version.id if version else None,
                prompt=prompt,
                model=result.model,
                model_version=result.model_version,
                provider=result.provider,
                key_source=result.key_source,
            )
        )
    return detail(user_id, draft_id)
