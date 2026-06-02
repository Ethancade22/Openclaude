from __future__ import annotations

from summarizer import summarize, summarize_batch

try:
    from mcp.server.fastmcp import FastMCP
except ImportError:  # pragma: no cover
    FastMCP = None


def health_check() -> dict[str, bool]:
    return {"healthy": True}


def create_server():
    if FastMCP is None:
        raise RuntimeError("Install requirements.txt to run the MCP server")
    mcp = FastMCP("summarizer")
    mcp.tool()(summarize)
    mcp.tool()(summarize_batch)
    mcp.tool()(health_check)
    return mcp


def main() -> None:
    create_server().run()
