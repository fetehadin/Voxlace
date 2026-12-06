"""Idea starters (FR-61): GET /ideas/starters, POST /ideas, the profile's starters, guests."""

from app.ai.client import GenerationResult
from app.services import ideas
from tests.api.conftest import FakeAI
from tests.api.test_api import upload
from tests.api.test_guest import guest as guest  # noqa: F401 (a fixture)

API = "/api/v1"


class IdeaAI(FakeAI):
    def __init__(self, text="“Make it work, then make it right.”\nMy take: ship small.\n"
                 "SOURCE: Kent Beck"):  # fmt: skip
        super().__init__()
        self.text, self.prompts = text, []

    def generate(self, prompt, purpose="draft", temperature=0.9):
        self.prompts.append((purpose, prompt))
        return GenerationResult(self.text, "gemini-flash-latest", "google", "gemini-3.8-flash")


def test_the_chips_start_as_quote_fact_resource_tip(api):
    r = api.get(f"{API}/ideas/starters")
    assert r.status_code == 200
    assert [c["label"] for c in r.json()["chips"]] == ["Quote", "Fact", "Resource", "Tip"]
    assert len(r.json()["options"]) == 8


def test_profile_picks_four_and_adds_two_of_their_own(api):
    picks = {"idea_starters": ["myth", "tool"], "custom_starters": ["A lesson from my classroom"]}
    r = api.put(f"{API}/profile", json=picks)
    assert r.status_code == 200, r.text
    assert r.json()["idea_starters"] == ["myth", "tool"]
    chips = api.get(f"{API}/ideas/starters").json()["chips"]
    assert [c["key"] for c in chips] == ["myth", "tool", "custom:0"]
    too_many = api.put(f"{API}/profile", json={"custom_starters": ["a", "b", "c"]})
    assert too_many.status_code == 422
    unknown = api.put(f"{API}/profile", json={"idea_starters": ["horoscope"]})
    assert unknown.status_code == 422


def test_one_tap_one_idea_draft_with_its_reminder(api):
    upload(api)
    api.state["ai"] = ai = IdeaAI()
    r = api.post(f"{API}/ideas", json={"starter": "quote", "platforms": ["telegram"]})
    assert r.status_code == 201, r.text
    t = r.json()
    assert t["title"] == "Quote, with my take" and t["checkin_id"] is None
    assert len(t["drafts"]) == 1 and "SOURCE" not in t["drafts"][0]["text"]
    talk = [m["text"] for m in t["messages"] if not m["card"]]
    assert talk[0] == "Quote, with my take"
    assert "Edit it so it sounds like you" in talk[-1] and "Check who said the quote" in talk[-1]
    assert ai.prompts[0][0] == "idea"
    # The exact prompt is logged (rule 9).
    logged = api.get(f"{API}/drafts/{t['drafts'][0]['id']}/prompt").json()
    assert "name its author only when you are sure" in logged["prompt"]


def test_a_source_is_never_used_twice(api):
    api.state["ai"] = ai = IdeaAI()
    api.post(f"{API}/ideas", json={"starter": "quote", "platforms": ["x"]})
    api.post(f"{API}/ideas", json={"starter": "quote", "platforms": ["x"]})
    assert (
        "Kent Beck" not in ai.prompts[0][1].split("again (already used in earlier posts):")[1][:40]
    )
    assert "Kent Beck" in ai.prompts[1][1]


def test_a_dead_link_is_removed_and_the_chat_says_so(api, monkeypatch):
    monkeypatch.setattr(
        ideas, "remove_dead",
        lambda text: (text.replace("https://example.org/gone", ""), ["https://example.org/gone"]),
    )  # fmt: skip
    api.state["ai"] = IdeaAI("A guide worth reading https://example.org/gone\nSOURCE: Example")
    t = api.post(f"{API}/ideas", json={"starter": "resource", "platforms": ["x"]}).json()
    assert "example.org/gone" not in t["drafts"][0]["text"]
    note = [m["text"] for m in t["messages"] if not m["card"]][-1]
    assert "I removed a link that didn't open: https://example.org/gone" in note


def test_an_unknown_starter_is_refused(api):
    r = api.post(f"{API}/ideas", json={"starter": "custom:5", "platforms": ["x"]})
    assert r.status_code == 400 and r.json()["error"]["code"] == "unknown_starter"


def test_a_guest_gets_a_life_quote(guest):  # noqa: F811
    guest.state["ai"] = ai = IdeaAI()
    r = guest.post(f"{API}/guest/drafts", json={"starter": "quote", "platforms": ["x"]})
    assert r.status_code == 200, r.text
    assert "SOURCE" not in r.json()["drafts"][0]["text"]
    assert "about life, work or learning" in ai.prompts[0][1]
    assert ai.prompts[0][0] == "guest_idea"
