"""FR-60: scoring the Amharic voice test."""

from types import SimpleNamespace

from app import transcribe_eval as te


def test_a_perfect_transcript_scores_zero_whatever_the_punctuation():
    assert te.cer("ዛሬ አዲስ ገጽ ሰራሁ።", "ዛሬ አዲስ ገጽ ሰራሁ") == 0
    assert te.wer("Today, I shipped it.", "today i shipped it") == 0


def test_one_wrong_word_in_four():
    assert te.wer("ዛሬ አዲስ ገጽ ሰራሁ", "ዛሬ አዲስ ቤት ሰራሁ") == 0.25
    assert 0 < te.cer("ዛሬ አዲስ ገጽ ሰራሁ", "ዛሬ አዲስ ቤት ሰራሁ") < 0.25


def test_each_clip_goes_to_each_model_alone(tmp_path):
    (tmp_path / "01.webm").write_bytes(b"a")
    (tmp_path / "01.txt").write_text("ዛሬ አዲስ ገጽ ሰራሁ")
    (tmp_path / "02.webm").write_bytes(b"b")  # no .txt: skipped
    asked = []

    class Client:
        def transcribe(self, audio, mime, amharic, only):
            asked.append((audio, mime, amharic, only))
            return SimpleNamespace(text="ዛሬ አዲስ ገጽ ሰራሁ" if only == "google" else "zare")

    results = te.run(tmp_path, Client(), pause=0)
    assert asked == [(b"a", "audio/webm", True, "google"), (b"a", "audio/webm", True, "groq")]
    assert [(r.provider, r.cer) for r in results][0] == ("google", 0)
    assert "| google | 1 | 0.0% | 0.0% |" in te.report(results)
