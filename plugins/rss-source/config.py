from __future__ import annotations

import json
import os
from dataclasses import dataclass


@dataclass(frozen=True)
class FeedConfig:
    source_id: str
    name: str
    url: str


DEFAULT_FEEDS = {
    "hacker-news": FeedConfig(
        source_id="hacker-news",
        name="Hacker News",
        url="https://hnrss.org/newest",
    ),
    "ai-news": FeedConfig(
        source_id="ai-news",
        name="AI News",
        url="https://news.ycombinator.com/rss",
    ),
}


def load_feeds() -> dict[str, FeedConfig]:
    raw = os.environ.get("OPENCLAUDE_RSS_FEEDS")
    if not raw:
        return DEFAULT_FEEDS

    parsed = json.loads(raw)
    feeds: dict[str, FeedConfig] = {}
    for item in parsed:
        source_id = str(item["source_id"])
        feeds[source_id] = FeedConfig(
            source_id=source_id,
            name=str(item.get("name", source_id)),
            url=str(item["url"]),
        )
    return feeds
