# Rule: Test files

When editing test files (`*.test.ts`, `*.spec.ts`, `test_*.py`):

- TypeScript tests: Vitest with `describe/it/expect`
- Python tests: pytest with `def test_*` functions
- Never depend on external network — mock all HTTP calls
- Each test must be independent — no shared mutable state between tests
- Test the public API, not implementation details
- Include at least: happy path, edge case, error case
