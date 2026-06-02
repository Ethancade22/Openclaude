import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from summarizer import summarize, summarize_batch


def test_summarize_respects_max_length() -> None:
    content = "First sentence is useful. Second sentence is also useful. Third sentence is extra."

    result = summarize(content, max_length=32)

    assert len(result) <= 32
    assert result


def test_summarize_batch() -> None:
    result = summarize_batch(["Alpha beta gamma.", "Delta epsilon zeta."], max_length=20)

    assert result == ["Alpha beta gamma.", "Delta epsilon zeta."]
