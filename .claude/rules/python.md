# Rule: Python files

When editing `.py` files in `plugins/`:

- Use Python 3.11+ features (type hints with `|` union syntax, `match` statements)
- MCP Server must implement `fetch` and `health_check` tools
- Output must follow `shared/types/` interface contracts (ContentItem, FetchResult)
- Use `mcp` Python SDK for MCP Server implementation
- All external HTTP requests must have timeout and error handling
- Tests must use mock data, never depend on external network
- File naming: snake_case (e.g., `rss_source.py`, not `rssSource.py`)
- Use `ruff` for linting, no `flake8` or `pylint`
