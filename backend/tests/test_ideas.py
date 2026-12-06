"""Idea starters (FR-61): starters, the SOURCE line, the prompt's knowledge rules, and links."""

import httpx

from app.models import PlatformProfile, Profile
from app.services import ideas, links, uploads


def profile(**kw):
    return Profile(**{"idea_starters": ["quote", "fact", "resource", "tip"],
                      "custom_starters": [], **kw})  # fmt: skip


def test_the_default_chips_are_quote_fact_resource_tip():
    assert [s.label for s in ideas.starters_for(profile())] == ["Quote", "Fact", "Resource", "Tip"]


def test_picked_built_ins_then_up_to_two_of_their_own():
    p = profile(idea_starters=["myth", "book"], custom_starters=["A lesson from class", "x", "y"])
    chips = ideas.starters_for(p)
    assert [(s.key, s.label) for s in chips] == [
        ("myth", "Myth"), ("book", "Book"),
        ("custom:0", "A lesson from class"), ("custom:1", "x"),
    ]  # fmt: skip


def test_the_source_line_is_kept_out_of_the_post():
    post, source = ideas.split_source("Great words.\n\nMy take: ship small.\nSOURCE: Kent Beck")
    assert (post, source) == ("Great words.\n\nMy take: ship small.", "Kent Beck")
    assert ideas.split_source("Just a tip.\nSOURCE: none") == ("Just a tip.", None)
    assert ideas.split_source("No line at all") == ("No line at all", None)


def test_the_prompt_asks_for_known_things_a_sure_author_and_no_repeats():
    rules = PlatformProfile(platform="x", char_limit=280, counting_rule="x_weighted",
                            tone_notes="direct", structure_notes="one idea")  # fmt: skip
    prompt = ideas.idea_prompt(
        rules, ideas.STARTERS["quote"][1], "A teacher.", "", ["Seneca"], "auto"
    )
    assert "name its author only when you are sure" in prompt
    assert "Don't use any of these sources again" in prompt and "Seneca" in prompt
    assert "Don't state anything about the writer's own work" in prompt
    assert "SOURCE:" in prompt and "280" in prompt


def test_dead_links_are_removed_and_named(monkeypatch):
    monkeypatch.setattr(uploads, "_public_address", lambda host: "93.184.216.34")

    def site(request: httpx.Request) -> httpx.Response:
        return httpx.Response(404 if request.url.path == "/gone" else 200)

    client = httpx.Client(transport=httpx.MockTransport(site))
    text, dead = links.remove_dead(
        "Read this: https://example.org/gone\nAnd https://example.org/guide.", client
    )
    assert dead == ["https://example.org/gone"]
    assert "gone" not in text and "https://example.org/guide." in text


def test_a_private_address_is_never_opened(monkeypatch):
    opened = []
    client = httpx.Client(
        transport=httpx.MockTransport(lambda r: opened.append(r) or httpx.Response(200))
    )
    _, dead = links.remove_dead("See http://127.0.0.1/admin", client)
    assert dead == ["http://127.0.0.1/admin"] and opened == []


def test_a_page_that_refuses_robots_still_counts_as_alive(monkeypatch):
    monkeypatch.setattr(uploads, "_public_address", lambda host: "93.184.216.34")
    client = httpx.Client(transport=httpx.MockTransport(lambda r: httpx.Response(403)))
    assert links.remove_dead("https://example.org/a", client) == ("https://example.org/a", [])
