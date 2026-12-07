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
