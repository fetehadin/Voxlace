"""POST /contact (no login): the Contact link's form, emailed to support (docs/API.md)."""

import re

from fastapi import APIRouter, Request
from pydantic import BaseModel, Field

from app.api.guest import address
from app.core.errors import AppError
from app.services import contact

router = APIRouter(tags=["contact"])

EMAIL = re.compile(r"^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$")


class ContactIn(BaseModel):
    email: str = Field(max_length=254)
    message: str = Field(max_length=4000)
    name: str = Field(default="", max_length=100)


@router.post("/contact", status_code=202)
def send_contact(body: ContactIn, request: Request) -> dict:
    email = body.email.strip()
    if not EMAIL.match(email):
        raise AppError("invalid_email", "That email address doesn't look right.")
    if not body.message.strip():
        raise AppError("missing_text", "Write a message first.")
    # A name with a line break or brackets could add mail headers: keep it plain.
    name = re.sub(r"[\r\n<>\"]", " ", body.name).strip()
    contact.send(email=email, message=body.message.strip(), name=name, visitor=address(request))
    return {"sent": True}
