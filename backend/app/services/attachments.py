"""Attachments on a draft (FR-58, ADR 0003).

The files stay in the user's browser. The server keeps only the list on `drafts.attachments`:
what each file is (kind, type, size, name, SHA-256), in posting order. That is enough to apply
Telegram's caption limit, to keep the bot from posting a draft whose files it doesn't have, and
to check that files sent later (to the AI, or with Post to Telegram now) are the same ones.
"""

import uuid

from app.core.db import user_session
from app.models import Draft
from app.services import library
from app.services.drafting import DraftError

MB = 1024 * 1024
TYPES = {
    "picture": {"image/jpeg", "image/png", "image/webp"},
    "video": {"video/mp4", "video/quicktime"},
    "pdf": {"application/pdf"},
}
MAX_BYTES = {"picture": 10 * MB, "video": 50 * MB, "pdf": 50 * MB}  # Telegram's bot caps
MAX_PICTURES = 4  # X takes 4; one Telegram album holds up to 10
EDITABLE = ("draft", "approved")  # once Posted or discarded, the list is history


def check(platform: str, items: list[dict]) -> None:
    """The platform rules for one draft's list. Raises DraftError with a plain reason."""

    def bad(message: str) -> DraftError:
        return DraftError("bad_attachments", message, 400)

    if len({a["id"] for a in items}) != len(items):
        raise bad("Each file can be added once.")
    kinds = {a["kind"] for a in items}
    if len(kinds) > 1:
        raise bad("Add pictures, one video or one PDF, not a mix.")
    for a in items:
        if a["content_type"] not in TYPES[a["kind"]]:
            raise bad("Add a JPEG, PNG or WebP picture, an MP4 or MOV video, or a PDF.")
        if a["bytes"] > MAX_BYTES[a["kind"]]:
            size = MAX_BYTES[a["kind"]] // MB
            raise bad(f"That file is too big: {a['kind']}s can be at most {size} MB.")
    if kinds == {"picture"} and len(items) > MAX_PICTURES:
        raise bad(f"A post can have at most {MAX_PICTURES} pictures.")
    if kinds & {"video", "pdf"} and len(items) > 1:
        raise bad("A post can have one video or one PDF.")
    if "pdf" in kinds and platform == "x":
        raise bad("X can't post PDFs.")


def replace(user_id: uuid.UUID, draft_id: uuid.UUID, items: list[dict]) -> library.DraftDetail:
    """Set a draft's whole list, in order (an empty list clears it)."""
    with user_session(user_id) as s:
        d = s.get(Draft, draft_id)
        if d is None:  # RLS hides other users' drafts, so this is also "not yours" (FR-29)
            raise DraftError("not_found", "Not found.", 404)
        if d.status not in EDITABLE:
            raise DraftError("not_editable", "This post can't change any more.", 409)
        check(d.platform, items)
        d.attachments = items
    return library.detail(user_id, draft_id)
