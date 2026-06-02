from __future__ import annotations

from typing import Any

from config import load_feeds
from parser import fetch_feed

try:
    from mcp.server.fastmcp import FastMCP
except ImportError:  # pragma: no cover - exercised only without optional MCP dependency
    FastMCP = None


def fetch(source_id: str) -> dict[str, Any]:
    feeds = load_feeds()
    if source_id not in feeds:
        return {
            "success": False,
            "items": [],
            "error": f"Unknown RSS source: {source_id}",
            "meta": {
                "sourceId": source_id,
                "fetchedAt": "",
                "newCount": 0,
                "dedupedCount": 0,
                "hasMore": False,
            },
        }
    feed = feeds[source_id]
    return fetch_feed(feed.source_id, feed.url)


def health_check() -> dict[str, bool]:
    return {"healthy": True}


def create_server():
    if FastMCP is None:
        raise RuntimeError("Install requirements.txt to run the MCP server")
    mcp = FastMCP("rss-source")
    mcp.tool()(fetch)
    mcp.tool()(health_check)
    return mcp


def main() -> None:
    create_server().run()
