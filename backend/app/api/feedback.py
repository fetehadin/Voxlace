"""Feedback (FR-64): send it, and read your own with the team's replies."""

from fastapi import APIRouter, Depends, Response

from app.core.auth import current_user
from app.schemas import FeedbackIn, FeedbackListOut, FeedbackOut
from app.services import feedback

router = APIRouter(prefix="/feedback", tags=["feedback"])


@router.post("", response_model=FeedbackOut, status_code=201)
def post_feedback(body: FeedbackIn, user_id=Depends(current_user)) -> FeedbackOut:
    return FeedbackOut(**feedback.send(user_id, body.kind, body.message, body.page))


@router.get("", response_model=FeedbackListOut)
def get_feedback(user_id=Depends(current_user)) -> FeedbackListOut:
    items = feedback.mine(user_id)
    unseen = sum(1 for i in items if i["reply"] and i["reply_seen_at"] is None)
    return FeedbackListOut(items=items, unseen_replies=unseen)


@router.post("/seen", status_code=204)
def post_seen(user_id=Depends(current_user)) -> Response:
    """The user has read the team's replies (the dot by Send feedback goes)."""
    feedback.mark_seen(user_id)
    return Response(status_code=204)
