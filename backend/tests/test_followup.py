"""Ask instead of guessing (FR-59): which check-ins are too thin to write from."""

import pytest

from app.services.followup import question_for


@pytest.mark.parametrize(
    ("text", "kind"),
    [
        ("Today I shipped", "shipped"),
        ("Shipped it!", "shipped"),
        ("Fixed a bug today", "fixed"),
        ("Learned something new this week", "learned"),
        ("Worked on stuff", "general"),
        ("Busy day", "general"),
        ("", "general"),
    ],
)
def test_a_thin_checkin_gets_one_question_of_its_kind(text, kind):
    q = question_for(text)
    assert q is not None and q.kind == kind and "?" in q.text


@pytest.mark.parametrize(
    "text",
    [
        "Today I shipped the login page",
        "Fixed the Telegram importer crashing on empty messages",
        "Learned how pgvector picks the nearest posts",
        "Gave a talk to 40 students about climate data",
        "ዛሬ አዲስ ገጽ ሰራሁ",  # another script: never asked about
    ],
)
def test_a_checkin_with_a_concrete_detail_is_written_straight_away(text):
    assert question_for(text) is None
