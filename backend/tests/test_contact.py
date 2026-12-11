"""POST /contact: the Contact form, emailed to support through Resend (no database)."""

import httpx
import pytest
from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.main import create_app
from app.services import contact


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("RESEND_API_KEY", "re_test")
    get_settings.cache_clear()
    contact._recent.clear()
    contact._day.clear()
    yield TestClient(create_app())
    get_settings.cache_clear()


@pytest.fixture
def sent(monkeypatch):
    calls = []

    def fake_post(url, **kw):
        calls.append((url, kw))
        return httpx.Response(200, json={"id": "e1"})

    monkeypatch.setattr(contact.httpx, "post", fake_post)
    return calls


def test_a_message_goes_to_support_with_the_visitor_as_reply_to(client, sent):
    r = client.post(
        "/api/v1/contact",
        json={"email": "sam@example.com", "message": "Hi there", "name": "Sam"},
    )
    assert r.status_code == 202 and r.json() == {"sent": True}
    url, kw = sent[0]
    assert url == "https://api.resend.com/emails"
    assert kw["headers"]["Authorization"] == "Bearer re_test"
    assert kw["json"]["to"] == ["voxlacesupport@gmail.com"]
    assert kw["json"]["reply_to"] == "sam@example.com"
    assert "Hi there" in kw["json"]["text"]


def test_a_bad_address_or_empty_message_is_refused_before_sending(client, sent):
    r = client.post("/api/v1/contact", json={"email": "nope", "message": "Hi"})
    assert r.json()["error"]["code"] == "invalid_email"
    r = client.post("/api/v1/contact", json={"email": "sam@example.com", "message": "  "})
    assert r.json()["error"]["code"] == "missing_text"
    assert sent == []


def test_a_name_cannot_add_mail_headers(client, sent):
    client.post(
        "/api/v1/contact",
        json={"email": "sam@example.com", "message": "Hi", "name": "Sam\r\nBcc: x@y.z"},
    )
    assert "\n" not in sent[0][1]["json"]["subject"]


def test_five_an_hour_per_visitor(client, sent):
    body = {"email": "sam@example.com", "message": "Hi"}
    codes = [client.post("/api/v1/contact", json=body).status_code for _ in range(6)]
    assert codes == [202] * 5 + [429]


def test_without_a_key_or_when_resend_refuses_it_says_so(client, monkeypatch):
    monkeypatch.setattr(
        contact.httpx, "post", lambda url, **kw: httpx.Response(403, json={"message": "x"})
    )
    r = client.post("/api/v1/contact", json={"email": "sam@example.com", "message": "Hi"})
    assert (r.status_code, r.json()["error"]["code"]) == (503, "contact_unavailable")
    monkeypatch.setenv("RESEND_API_KEY", "")
    get_settings.cache_clear()
    r = client.post("/api/v1/contact", json={"email": "sam@example.com", "message": "Hi"})
    assert (r.status_code, r.json()["error"]["code"]) == (503, "contact_unavailable")
