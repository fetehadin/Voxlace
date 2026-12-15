"""A short id for every request (NFR-20): sent back as the X-Request-ID header, written on every
log line the request makes, and shown with "Something went wrong" errors, so a user's report
("reference 3f9c2a7b1d04") leads straight to the log lines and the Admin → System entry."""

import logging
import uuid
from contextvars import ContextVar

REQUEST_ID: ContextVar[str] = ContextVar("request_id", default="-")
HEADER = b"x-request-id"


def new_id() -> str:
    return uuid.uuid4().hex[:12]


class RequestIdMiddleware:
    """Plain ASGI middleware: no buffering, so streaming and uploads are untouched."""

    def __init__(self, app) -> None:
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        rid = new_id()
        scope.setdefault("state", {})["request_id"] = rid  # read by the 500 handler
        token = REQUEST_ID.set(rid)  # copied into the thread a sync route runs on

        async def send_with_id(message):
            if message["type"] == "http.response.start":
                message.setdefault("headers", [])
                message["headers"] = [*message["headers"], (HEADER, rid.encode())]
            await send(message)

        try:
            await self.app(scope, receive, send_with_id)
        finally:
            REQUEST_ID.reset(token)


class RequestIdFilter(logging.Filter):
    """Adds %(request_id)s to every log record ("-" outside a request)."""

    def filter(self, record: logging.LogRecord) -> bool:
        record.request_id = REQUEST_ID.get()
        return True
