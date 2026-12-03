"""Attachments on a draft (FR-58, ADR 0003): the server keeps only the list of what is
attached, checked against each platform's rules and private to its owner. The files stay in the
browser, so the bot never posts a draft with attachments at its time: it is due instead."""

import uuid

from app.services import telegram as telegram_service
from tests.api.test_telegram import (
    _approved_telegram_draft,
    _channel_sends,
    _connected,
    _plan,
    bot,  # noqa: F401  (fixture)
)

API = "/api/v1"


def item(kind: str = "picture", content_type: str = "image/jpeg", size: int = 1000, **extra):
    return {
        "id": str(uuid.uuid4()),
        "kind": kind,
        "content_type": content_type,
        "bytes": size,
        "file_name": "shot.jpg",
        "sha256": "ab" * 32,
        **extra,
    }


def _draft(api, platform: str = "x") -> str:
    r = api.post(f"{API}/drafts/generate", json={"platform": platform, "topic": "ship"})
    assert r.status_code == 201, r.text
    return r.json()["id"]


def _put(api, did: str, items: list):
    return api.put(f"{API}/drafts/{did}/attachments", json={"attachments": items})


def test_the_list_is_kept_in_order_and_can_be_cleared(api):
    did = _draft(api)
    a, b = item(), item(content_type="image/png")
    r = _put(api, did, [b, a])
    assert r.status_code == 200, r.text
    assert [x["id"] for x in r.json()["attachments"]] == [b["id"], a["id"]]
    assert api.get(f"{API}/drafts/{did}").json()["attachments"][1] == a
    assert _put(api, did, []).json()["attachments"] == []


def test_platform_rules_are_checked_with_a_plain_reason(api):
    x, li = _draft(api), _draft(api, "linkedin")
    refused = {
        "five pictures": (x, [item() for _ in range(5)]),
        "a mix": (x, [item(), item("video", "video/mp4")]),
        "two videos": (li, [item("video", "video/mp4"), item("video", "video/mp4")]),
        "a PDF on X": (x, [item("pdf", "application/pdf")]),
        "a GIF": (x, [item(content_type="image/gif")]),
        "a big picture": (x, [item(size=10 * 1024 * 1024 + 1)]),
        "a big video": (x, [item("video", "video/mp4", size=50 * 1024 * 1024 + 1)]),
    }
    for why, (did, items) in refused.items():
        r = _put(api, did, items)
        assert (r.status_code, r.json()["error"]["code"]) == (400, "bad_attachments"), why
    assert _put(api, li, [item("pdf", "application/pdf")]).status_code == 200
    assert _put(api, x, [item("video", "video/quicktime")]).status_code == 200


def test_a_fingerprint_must_look_like_sha256(api):
    r = _put(api, _draft(api), [item(sha256="not-a-hash")])
    assert r.status_code == 422


def test_another_user_can_never_see_or_change_them(api, make_user):
    did = _draft(api)
    _put(api, did, [item()])
    owner = api.state["user"]
    api.state["user"] = make_user()
    assert _put(api, did, []).status_code == 404
    api.state["user"] = owner
    assert len(api.get(f"{API}/drafts/{did}").json()["attachments"]) == 1


def test_posted_drafts_can_no_longer_change(api):
    did = _draft(api)
    api.patch(f"{API}/drafts/{did}", json={"status": "approved"})
    api.patch(f"{API}/drafts/{did}", json={"status": "published"})
    r = _put(api, did, [item()])
    assert (r.status_code, r.json()["error"]["code"]) == (409, "not_editable")


def test_a_telegram_caption_is_limited_to_1024_characters(api):
    did = _draft(api, "telegram")
    api.patch(f"{API}/drafts/{did}", json={"text": "a" * 1100})
    assert api.get(f"{API}/drafts/{did}").json()["length"]["limit"] == 4096
    r = _put(api, did, [item()])
    assert r.json()["length"] == {"count": 1100, "limit": 1024, "over": True}
    refused = api.patch(f"{API}/drafts/{did}", json={"status": "approved"})
    assert refused.json()["error"]["code"] == "over_limit"


def test_the_bot_leaves_a_draft_with_files_to_the_user(api, bot, owner_engine):  # noqa: F811
    _connected(api)
    did = _approved_telegram_draft(api)
    _put(api, did, [item()])
    _plan(owner_engine, did, -1)
    assert telegram_service.send_due(bot) == 0
    assert _channel_sends(bot) == []
    due = [d["id"] for d in api.get(f"{API}/me/notifications").json()["due"]]
    assert did in due  # the files are in the browser: the user posts it

    r = api.post(f"{API}/drafts/{did}/publish")  # Post now without the files
    assert (r.status_code, r.json()["error"]["code"]) == (409, "attachment_missing")


def test_the_export_lists_what_was_attached(api):
    did = _draft(api)
    a = item()
    _put(api, did, [a])
    drafts = api.get(f"{API}/me/export").json()["drafts"]
    assert [d["attachments"] for d in drafts if d["attachments"]] == [[a]]


class FileTelegram:
    """Records what the bot posted with files, on top of the usual fake."""

    def __init__(self, fake) -> None:
        self.fake = fake
        self.posts: list[tuple] = []
        fake.send_photos = lambda chat, caption, photos: self._log("photos", caption, photos)
        fake.send_file = lambda chat, caption, kind, data, t, name: self._log(
            kind, caption, [(data, t)]
        )

    def _log(self, kind, caption, items) -> int:
        self.posts.append((kind, caption, [t for _, t in items]))
        return 1


def _real(data: bytes, kind="picture", content_type="image/jpeg") -> dict:
    import hashlib

    return item(kind, content_type, size=len(data), sha256=hashlib.sha256(data).hexdigest())


def _post_now(api, did: str, files: list[bytes]):
    parts = [("file", (f"f{i}", data, "application/octet-stream")) for i, data in enumerate(files)]
    return api.post(f"{API}/drafts/{did}/publish", files=parts or None)


def test_post_now_sends_the_pictures_with_the_text_in_one_message(api, bot):  # noqa: F811
    sent = FileTelegram(bot)
    _connected(api)
    did = _approved_telegram_draft(api)
    one, two = b"\xff\xd8 first", b"\x89PNG second"
    _put(api, did, [_real(one), _real(two, content_type="image/png")])
    text = api.get(f"{API}/drafts/{did}").json()["text"]

    r = _post_now(api, did, [one, two])
    assert r.status_code == 200, r.text
    assert r.json()["status"] == "published"
    assert sent.posts == [("photos", text, ["image/jpeg", "image/png"])]
    assert _channel_sends(bot) == []  # no separate text message


def test_post_now_sends_a_video_with_its_caption(api, bot):  # noqa: F811
    sent = FileTelegram(bot)
    _connected(api)
    did = _approved_telegram_draft(api)
    clip = b"\x00\x00\x00 ftypmp42"
    _put(api, did, [_real(clip, "video", "video/mp4")])
    assert _post_now(api, did, [clip]).status_code == 200
    assert [p[0] for p in sent.posts] == ["video"]


def test_post_now_refuses_files_that_are_not_the_draft_s(api, bot):  # noqa: F811
    sent = FileTelegram(bot)
    _connected(api)
    did = _approved_telegram_draft(api)
    _put(api, did, [_real(b"the real one")])
    for files in ([b"another picture"], [], [b"the real one", b"extra"]):
        r = _post_now(api, did, files)
        assert (r.status_code, r.json()["error"]["code"]) == (409, "attachment_missing")
    assert sent.posts == []
    assert api.get(f"{API}/drafts/{did}").json()["status"] == "approved"
