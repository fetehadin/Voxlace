"""The About-you form and the summary card (FR-17, FR-18, FR-24, FR-33, FR-44).

The summary card is written by the AI only from what the user told us (their answers, their
projects with each one's status, and resume or portfolio text they reviewed), never from their
posts: an old post isn't today's truth. A name the answers never gave gets one rewrite; any
left come back for the user to check. Drafts read the card as background, never as today's
news (FR-18, FR-19).
"""

import uuid
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from string import Template

from sqlalchemy.dialects.postgresql import insert

from app.ai.client import AIClient, default_client, for_user
from app.checks import new_names
from app.core.db import user_session
from app.importers.common import DEFAULT_EXCLUDED_HASHTAGS
from app.models import Profile
from app.services.uploads import reviewed_texts

TEMPLATE = Template((Path(__file__).parents[1] / "ai" / "prompts" / "summary.md").read_text())

# Label shown to the AI for each answer, in form order (FR-17, FR-33).
FIELDS = {
    "role": "Role",
    "stack": "Stack and tools",
    "current_projects": "Current projects",
    "focus": "Focus",
    "goal": "Posting goal",
    "topics": "Topics they post about",
    "audience": "Audience (who and where)",
    "avoid_list": "Things to avoid",
    "voice_words": "Words that describe their voice",
    "links": "Links",
    "discipline": "Profession",
    "audience_kind": "Writing mostly for",
    "main_goal": "Main goal of posting",
    "usual_hours": "When they usually post",
    "seniority": "Seniority",
    "facts": "Facts they are happy to share",
    "emoji_habit": "Emoji habits",
    "hashtag_habit": "Hashtag habits",
    "portfolio_url": "Portfolio",
}
UPLOAD_CHARS = 4000  # per reviewed upload in the summary prompt
UPLOAD_LABELS = {"resume": "Resume", "portfolio": "Portfolio page"}


def get_profile(user_id: uuid.UUID) -> Profile:
    with user_session(user_id) as s:
        s.execute(insert(Profile).values(user_id=user_id).on_conflict_do_nothing())
        profile = s.get(Profile, user_id)
        s.expunge(profile)
        return profile


def update_profile(user_id: uuid.UUID, changes: dict) -> Profile:
    get_profile(user_id)  # make sure the row exists
    with user_session(user_id) as s:
        profile = s.get(Profile, user_id)
        for name, value in changes.items():
            if name == "summary_card":
                profile.summary_updated_at = datetime.now(UTC)
            setattr(profile, name, value)
        s.flush()
        s.refresh(profile)
        s.expunge(profile)
        return profile


def excluded_hashtags(user_id: uuid.UUID) -> list[str]:
    """FR-44: the user's own list, or the default list until they edit it."""
    tags = get_profile(user_id).excluded_hashtags
    return list(DEFAULT_EXCLUDED_HASHTAGS) if tags is None else tags


STATUS_WORDS = {"done": "finished", "live": "live", "building": "building", "idea": "idea",
                "paused": "paused"}  # fmt: skip
SUMMARY_CHECKS = 1  # one rewrite when the card names something nobody gave


@dataclass(frozen=True)
class Summary:
    profile: Profile
    unknown_names: list[str]  # still in the card after the rewrite: the user checks them


def summary_answers(profile: Profile, uploads: list[tuple[str, str]] | None = None) -> str:
    """Everything the card may say: the answers, the projects with their status, and reviewed
    uploads (FR-20, FR-21). Never their posts: an old post isn't today's truth."""
    lines = [
        f"- {label}: {getattr(profile, name).strip()}"
        for name, label in FIELDS.items()
        if getattr(profile, name).strip()
    ]
    for p in profile.projects or []:
        status = STATUS_WORDS.get(p.get("status") or "")
        details = ", ".join(x for x in (p.get("line"), status and f"status: {status}",
                                        p.get("link")) if x)  # fmt: skip
        lines.append(f"- Project: {p['name']}" + (f" ({details})" if details else ""))
    # Reviewed resume/portfolio text, contacts already removed.
    extra = "".join(
        f"\n\n## From their {UPLOAD_LABELS.get(kind, kind).lower()} "
        f"(contact details removed, reviewed by them)\n{text[:UPLOAD_CHARS]}"
        for kind, text in uploads or []
    )
    return ("\n".join(lines) or "(nothing yet)") + extra


def summary_prompt(answers: str, unknown: list[str] | None = None) -> str:
    fix = (
        "\n## Fix this\nYour last card named things that aren't in what they told us: "
        + ", ".join(unknown)
        + ". Take them out, or say what is given instead.\n"
        if unknown
        else ""
    )
    return TEMPLATE.substitute(answers=answers, fix=fix)


def write_summary(user_id: uuid.UUID, ai: AIClient | None = None) -> Summary:
    """FR-18: the ~150-word card, only from what the user told us (answers, projects, reviewed
    uploads). Every draft treats it as facts, so a name nobody gave gets one rewrite; any left
    after that come back for the user to check."""
    ai = for_user(ai or default_client(), user_id)
    answers = summary_answers(get_profile(user_id), reviewed_texts(user_id))
    card = ai.generate(summary_prompt(answers), purpose="summary").text.strip()
    unknown = new_names(card, answers)
    for _ in range(SUMMARY_CHECKS):
        if not unknown:
            break
        retry = ai.generate(summary_prompt(answers, unknown), purpose="summary").text.strip()
        if retry:
            card, unknown = retry, new_names(retry, answers)
    return Summary(update_profile(user_id, {"summary_card": card}), unknown)
