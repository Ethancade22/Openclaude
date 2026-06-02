import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from dedup import DedupIndex, compute_simhash


def test_compute_simhash_is_stable() -> None:
    assert compute_simhash("hello world") == compute_simhash("hello world")


def test_check_duplicate_by_url() -> None:
    index = DedupIndex()
    simhash = compute_simhash("hello world")

    first = index.check_duplicate("https://example.com/a", simhash)
    second = index.check_duplicate("https://example.com/a/", compute_simhash("different text"))

    assert first["is_duplicate"] is False
    assert second["is_duplicate"] is True
    assert second["matchedLevel"] == "url"


def test_different_content_is_not_duplicate() -> None:
    index = DedupIndex()
    index.check_duplicate("https://example.com/a", compute_simhash("rust ownership model"))

    result = index.check_duplicate("https://example.com/b", compute_simhash("banana bread recipe"))

    assert result["is_duplicate"] is False
