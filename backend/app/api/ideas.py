"""Idea starters (FR-61, ADR 0004): the chips under the box, and one tap → one idea post."""

import uuid

from fastapi import APIRouter, Depends

from app.ai.client import AIClient
from app.api.deps import get_ai
from app.api.shapes import thread_out
from app.core.auth import current_user
from app.core.concurrency import ai_route
from app.core.errors import AppError
from app.schemas import IdeaIn, StarterOut, StartersOut, ThreadOut
from app.services import ideas, threads
from app.services.drafting import DraftError
from app.services.profile import get_profile

router = APIRouter(prefix="/ideas", tags=["ideas"])


@router.get("/starters", response_model=StartersOut)
def starters(user_id: uuid.UUID = Depends(current_user)) -> StartersOut:
    chips = ideas.starters_for(get_profile(user_id))
    return StartersOut(
        chips=[StarterOut(key=s.key, label=s.label) for s in chips],
        options=[StarterOut(key=k, label=v[0]) for k, v in ideas.STARTERS.items()],
    )


@router.post("", response_model=ThreadOut, status_code=201)
@ai_route()
def write(
    body: IdeaIn, user_id: uuid.UUID = Depends(current_user), ai: AIClient = Depends(get_ai)
) -> ThreadOut:
    """One tap: a new chat with one idea draft per platform. A platform that fails comes back
    in `failures`."""
    try:
        thread_id, failed = ideas.write(user_id, body.starter, body.platforms, ai)
    except DraftError as e:
        raise AppError(e.code, e.message, e.status) from e
    return thread_out(threads.detail(user_id, thread_id), [threads.Failure(*f) for f in failed])
