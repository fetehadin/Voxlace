"""The chat board (FR-40, FR-46): start a thread from what you did today, list past threads,
read one, and generate a draft card per platform into it. Rename, pin, archive, delete or
retitle a chat (FR-55). Revising a card is
POST /drafts/{id}/revise; another platform's version is POST /drafts/{id}/convert."""

import json
import logging
import queue
import threading
import uuid
from collections.abc import Iterator

from fastapi import APIRouter, Depends, Request, Response
from fastapi.responses import StreamingResponse

from app.ai.client import AIClient
from app.api.deps import get_ai
from app.api.shapes import thread_out
from app.core.auth import current_user
from app.core.concurrency import ai_route, ai_slots
from app.core.errors import AppError
from app.schemas import (
    ClaimIn,
    QuestionOut,
    ThreadDeletedOut,
    ThreadGenerateIn,
    ThreadIn,
    ThreadOut,
    ThreadPatchIn,
    ThreadRowOut,
    ThreadsOut,
)
from app.services import guest, threads
from app.services.drafting import DraftError

router = APIRouter(prefix="/threads", tags=["threads"])
log = logging.getLogger(__name__)
SOMETHING_WRONG = "Something went wrong on our side. Your check-in is kept; try again."


def _fail(e: DraftError) -> AppError:
    return AppError(e.code, e.message, e.status)


@router.post("", response_model=ThreadOut, status_code=201)
def start_thread(body: ThreadIn, user_id: uuid.UUID = Depends(current_user)) -> ThreadOut:
    """ "Save": the text becomes that day's check-in and the first message of a new thread."""
    try:
        return thread_out(threads.start(user_id, body.text, body.day))
    except DraftError as e:
        raise _fail(e) from e


@router.post("/claim", response_model=ThreadOut, status_code=201)
def claim(body: ClaimIn, user_id: uuid.UUID = Depends(current_user)) -> ThreadOut:
    """FR-47: after login, the drafts written as a guest become one chat in this account."""
    try:
        return thread_out(guest.claim(user_id, body.receipts))
    except DraftError as e:
        raise _fail(e) from e


def _row(thread, platforms: list[str]) -> ThreadRowOut:
    return ThreadRowOut(
        id=thread.id,
        title=thread.title,
        platforms=platforms,
        updated_at=thread.updated_at,
        pinned=thread.pinned,
        archived=thread.archived_at is not None,
    )


@router.get("", response_model=ThreadsOut)
def list_threads(user_id: uuid.UUID = Depends(current_user)) -> ThreadsOut:
    """Pinned first, then last touched first; archived chats are included and flagged."""
    return ThreadsOut(items=[_row(r.thread, r.platforms) for r in threads.list_threads(user_id)])


@router.patch("/{thread_id}", response_model=ThreadRowOut)
def patch_thread(
    thread_id: uuid.UUID, body: ThreadPatchIn, user_id: uuid.UUID = Depends(current_user)
) -> ThreadRowOut:
    """FR-55: rename, pin or archive."""
    try:
        thread = threads.update(
            user_id, thread_id, title=body.title, pinned=body.pinned, archived=body.archived
        )
    except DraftError as e:
        raise _fail(e) from e
    return _row(thread, threads.platforms_of(user_id, thread_id))


@router.post("/{thread_id}/title", response_model=ThreadRowOut)
@ai_route()
def regenerate_title(
    thread_id: uuid.UUID,
    user_id: uuid.UUID = Depends(current_user),
    ai: AIClient = Depends(get_ai),
) -> ThreadRowOut:
    """FR-55: a short title written by the AI from the chat's check-in."""
    try:
        thread = threads.regenerate_title(user_id, thread_id, ai)
    except DraftError as e:
        raise _fail(e) from e
    return _row(thread, threads.platforms_of(user_id, thread_id))


@router.delete("/{thread_id}", response_model=ThreadDeletedOut)
def delete_thread(
    thread_id: uuid.UUID, user_id: uuid.UUID = Depends(current_user)
) -> ThreadDeletedOut:
    """FR-55: the chat and its unapproved drafts go; approved, scheduled and posted drafts stay."""
    try:
        return ThreadDeletedOut(kept_drafts=threads.delete_thread(user_id, thread_id))
    except DraftError as e:
        raise _fail(e) from e


@router.get("/{thread_id}", response_model=ThreadOut)
def read_thread(thread_id: uuid.UUID, user_id: uuid.UUID = Depends(current_user)) -> ThreadOut:
    try:
        return thread_out(threads.detail(user_id, thread_id))
    except DraftError as e:
        raise _fail(e) from e


@router.post("/{thread_id}/generate", response_model=ThreadOut, status_code=201)
def generate(
    thread_id: uuid.UUID,
    body: ThreadGenerateIn,
    request: Request,
    response: Response,
    user_id: uuid.UUID = Depends(current_user),
    ai: AIClient = Depends(get_ai),
):
    """One draft card per platform. A platform that can't be written comes back in
    `failures`; the others still arrive. A new chat whose check-in is too thin gets one
    `question` instead (200, no drafts), unless it carries the `answer` or says `anyway`.

    With `Accept: text/event-stream` the cards arrive one by one as they're ready: one
    event per platform, `{"platform", "thread"}`, then `{"done": true, "thread"}`. A
    question, and any error before writing starts, still come back as plain JSON."""
    release = _hold_slot(f"user:{user_id}")  # 429/503 here, before anything is written
    try:
        if body.answer is not None:
            threads.answer(user_id, thread_id, body.answer)
        elif not body.anyway and (q := threads.ask_first(user_id, thread_id)):
            response.status_code = 200
            out = thread_out(threads.detail(user_id, thread_id))
            out.question = QuestionOut(kind=q.kind, text=q.text)
            return out
        if "text/event-stream" in request.headers.get("accept", ""):
            events = _write_in_background(user_id, thread_id, body, ai, release)
            return StreamingResponse(
                _read(events),
                status_code=201,
                media_type="text/event-stream",
                headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"},
            )
        notices: list[threads.Failure] = []
        detail, failures = threads.generate(
            user_id, thread_id, body.platforms, ai=ai, hook_type=body.hook_type, notices=notices
        )
        return thread_out(detail, failures, notices)
    except DraftError as e:
        raise _fail(e) from e
    finally:
        if not release.handed_over:
            release()


class _Release:
    """Gives back one AI slot, once, whoever calls it last. `handed_over` when the writing
    thread owns it."""

    def __init__(self, slot) -> None:
        self._slot, self._lock, self._done, self.handed_over = slot, threading.Lock(), False, False

    def __call__(self) -> None:
        with self._lock:
            if self._done:
                return
            self._done = True
        self._slot.__exit__(None, None, None)


def _hold_slot(key: str) -> _Release:
    slot = ai_slots().hold(key)
    slot.__enter__()
    return _Release(slot)


def _event(data: dict) -> str:
    return f"data: {json.dumps(data, default=str)}\n\n"


def _write_in_background(
    user_id, thread_id, body: ThreadGenerateIn, ai: AIClient, release: _Release
) -> queue.Queue:
    """Start writing on a thread of its own, which holds the AI slot until it ends, so the
    cards are saved even if the page closes or Stop is pressed before they arrive."""
    events: queue.Queue[dict | None] = queue.Queue()

    def work() -> None:
        notices: list[threads.Failure] = []
        failures: list[threads.Failure] = []

        def snapshot(**extra) -> dict:
            out = thread_out(threads.detail(user_id, thread_id), failures, notices)
            return {**extra, "thread": out.model_dump(mode="json")}

        try:
            for platform, failure in threads.generate_each(
                user_id, thread_id, body.platforms, ai=ai, hook_type=body.hook_type,
                notices=notices, in_order=False,
            ):  # fmt: skip
                if failure is not None:
                    failures.append(failure)
                events.put(snapshot(platform=platform))
            events.put(snapshot(done=True))
        except Exception:
            log.exception("writing drafts failed")
            events.put({"error": {"code": "internal_error", "message": SOMETHING_WRONG}})
        finally:
            release()
            events.put(None)

    release.handed_over = True
    threading.Thread(target=work, name="drafts", daemon=True).start()
    return events


def _read(events: queue.Queue) -> Iterator[str]:
    # A comment first, so the browser (and every proxy on the way) sees the stream begin.
    yield ": writing\n\n"
    while (event := events.get()) is not None:
        yield _event(event)
