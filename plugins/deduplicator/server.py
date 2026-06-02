from __future__ import annotations

from typing import Any

from dedup import check_duplicate, compute_simhash

try:
    from mcp.server.fastmcp import FastMCP
except ImportError:  # pragma: no cover
    FastMCP = None


def health_check() -> dict[str, bool]:
    return {"healthy": True}


def create_server():
    if FastMCP is None:
        raise RuntimeError("Install requirements.txt to run the MCP server")
    mcp = FastMCP("deduplicator")
    mcp.tool()(compute_simhash)
    mcp.tool()(check_duplicate)
    mcp.tool()(health_check)
    return mcp


def main() -> None:
    create_server().run()
