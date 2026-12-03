"""Attachments on a draft (FR-58, ADR 0003): the list of what is attached. The files
themselves stay in the user's browser and never come here."""

import uuid

from fastapi import APIRouter, Depends

from app.api.drafts import _detail, _fail
from app.core.auth import current_user
from app.schemas import AttachmentsIn, DraftDetailOut
from app.services import attachments
from app.services.drafting import DraftError

router = APIRouter(prefix="/drafts", tags=["attachments"])


@router.put("/{draft_id}/attachments", response_model=DraftDetailOut)
def set_attachments(
    draft_id: uuid.UUID, body: AttachmentsIn, user_id: uuid.UUID = Depends(current_user)
) -> DraftDetailOut:
    items = [a.model_dump(mode="json") for a in body.attachments]
    try:
        return _detail(attachments.replace(user_id, draft_id, items))
    except DraftError as e:
        raise _fail(e) from e
