from app.checks import (
    invented_numbers,
    leaked_names,
    longest_copy,
    longest_shared_run,
    made_up_names,
    shared_run,
)


def test_shared_run_finds_the_longest_phrase_ignoring_case_and_punctuation():
    assert shared_run("We shipped it. Big Day today!", "big day today, finally") == [
        "big",
        "day",
        "today",
    ]


def test_nothing_shared():
    assert longest_shared_run("alpha beta", "gamma delta") == 0
    assert longest_copy("alpha beta", []) == []


def test_longest_copy_picks_the_worst_example():
    assert len(longest_copy("one two three four", ["one two", "two three four"])) == 3


def test_amharic_words_count_as_words():
    assert longest_shared_run("ዛሬ ትንሽ ድል ነው", "ትንሽ ድል") == 2


def test_numbers_in_hashtags_handles_links_and_lists_are_not_facts():
    draft = "1. Day 7 of #10DaysGrind @fete2026 https://t.me/x/42 and 412 posts"
    assert invented_numbers(draft, "412 posts in") == ["7"]


# Made-up names (FR-18 summary card, FR-62 drafts)

from app.checks import new_names  # noqa: E402


def test_names_the_facts_never_gave_are_caught():
    facts = "Today I shipped the login page for Voxlace"
    draft = ("Just shipped the latest build of Voxlace – real-time voice chat. Integrated "
             "PostgreSQL sharding, a React Native front-end and an npm plugin.")  # fmt: skip
    assert new_names(draft, facts) == ["PostgreSQL", "React Native"]


def test_a_capital_at_the_start_of_a_sentence_is_not_a_name():
    assert new_names("Today was good. Shipping felt great!\nNext: tests.", "") == []


def test_tech_shaped_words_count_even_in_lowercase():
    assert new_names("Moved to next.js and gpt-4 with C++", "") == ["C++", "gpt-4", "next.js"]


def test_given_names_pass_in_any_case_and_everyday_words_are_fine():
    facts = "I teach at Addis Ababa University and post on LinkedIn about AI"
    text = "I teach at addis ababa university. On LinkedIn I write about AI, on Monday in June."
    assert new_names(text, facts) == []


def test_amharic_is_left_alone():
    assert new_names("ዛሬ አዲስ ገጽ ሰራሁ", "") == []


def test_hashtags_links_and_lone_small_words_are_not_names():
    draft = "Shipped it, The end. #SoftwareEngineering #BuildInPublic @fetedev https://x.com/a"
    assert new_names(draft, "shipped it") == []


EXAMPLE = "Big week at Paystack. We moved the Lagos team onto Kubernetes."


def test_a_name_from_an_example_post_is_caught_even_at_the_start_or_lowercased():
    draft = "Paystack taught me a lot. Today I fixed the login on my kubernetes setup."
    assert leaked_names(draft, "I fixed the login", [EXAMPLE]) == ["Paystack", "kubernetes"]


def test_an_example_name_the_facts_gave_is_fine():
    draft = "Kubernetes finally clicked for me."
    assert leaked_names(draft, "learned Kubernetes today", [EXAMPLE]) == []


def test_made_up_names_joins_new_and_leaked_once():
    draft = "Paystack taught me a lot. Shipped it with Acme Cloud and Lagos friends."
    assert made_up_names(draft, "shipped the release", [EXAMPLE]) == [
        "Acme Cloud",
        "Lagos",
        "Paystack",
    ]
