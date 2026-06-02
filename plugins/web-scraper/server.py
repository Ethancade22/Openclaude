from __future__ import annotations

from typing import Any

from scraper import scrape_url

try:
    from mcp.server.fastmcp import FastMCP
except ImportError:  # pragma: no cover
    FastMCP = None


def scrape(url: str) -> dict[str, Any]:
    return scrape_url(url)


def health_check() -> dict[str, bool]:
    return {"healthy": True}


def create_server():
    if FastMCP is None:
        raise RuntimeError("Install requirements.txt to run the MCP server")
    mcp = FastMCP("web-scraper")
    mcp.tool()(scrape)
    mcp.tool()(health_check)
    return mcp


def main() -> None:
    create_server().run()
