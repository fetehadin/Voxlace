"""Rule 10 (7 Dec 2026): one small AI call cuts what a draft made up; the code only accepts
a cut that removes, never one that adds."""

from app.ai.client import AIUnavailable, GenerationResult
from app.services.facts_check import check_facts, safe_cut

FACTS = "Fixed a slow page: the dashboard now loads in 1 second instead of 6."
PADDED = (
    "Fixed a slow page: the dashboard now loads in 1 second instead of 6.\n\n"
    "What I did: profiled the page and added server-side caching."
)


class Answer:
    def __init__(self, text: str | None):
        self.text = text
        self.purposes: list[str] = []

    def generate(self, prompt, purpose="draft", temperature=0.9):
        self.purposes.append(purpose)
        if self.text is None:
            raise AIUnavailable("down")
        return GenerationResult(self.text, "m", "google", "v")


def test_a_made_up_part_is_cut_and_the_check_prompt_is_kept_for_the_log():
    ai = Answer("Fixed a slow page: the dashboard now loads in 1 second instead of 6.")
    out = check_facts(ai, "linkedin", FACTS, PADDED)
    assert out.cut and "caching" not in out.text
    assert "profiled the page" in out.prompt and out.result is not None
    assert ai.purposes == ["facts_check"]


def test_nothing_added_keeps_the_draft():
    out = check_facts(Answer("NOTHING ADDED"), "x", FACTS, PADDED)
    assert not out.cut and out.text == PADDED and out.prompt is None


def test_the_ai_being_down_keeps_the_draft():
    assert check_facts(Answer(None), "x", FACTS, PADDED).text == PADDED


def test_a_fix_that_adds_or_breaks_is_refused():
    assert not safe_cut(PADDED, PADDED + " And it made users happy.", FACTS)  # longer
    assert not safe_cut(PADDED, "Fixed it in 2 hours.", FACTS)  # a new number
    assert not safe_cut(PADDED, "Fixed.", FACTS)  # almost nothing left
    assert safe_cut(PADDED, FACTS, FACTS)


def test_a_made_up_sign_off_handle_goes_with_its_line():
    from app.services.facts_check import drop_made_up_handles

    text = "Search is instant now.\n\nThanks for the reports!\n— @mychannel"
    assert drop_made_up_handles(text, "Fixed slow search") == (
        "Search is instant now.\n\nThanks for the reports!"
    )


def test_handles_links_and_placeholders_the_facts_gave_stay():
    from app.services.facts_check import drop_made_up_handles

    facts = "Shipped it with @sara, notes at https://x.dev/notes"
    text = "Shipped with @sara. Notes: https://x.dev/notes\nFollow @devnews for more [link]"
    assert drop_made_up_handles(text, facts) == (
        "Shipped with @sara. Notes: https://x.dev/notes\nFollow for more"
    )


def test_emails_hashtags_and_plain_text_are_left_alone():
    from app.services.facts_check import drop_made_up_handles

    text = "Day 6 of #10DaysGrind done.\nWrite to me: hi@example.com"
    assert drop_made_up_handles(text, "Day 6") == text
