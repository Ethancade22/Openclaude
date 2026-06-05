# Contributing

OpenClaude uses GitHub Flow with Conventional Commits. Keep changes small,
reviewable, and easy to connect to one intent.

## Branches

Create one branch per independent change:

- `feat/short-slug` for user-facing features.
- `fix/short-slug` for bug fixes.
- `docs/short-slug` for documentation and presentation work.
- `refactor/short-slug` for behavior-preserving code movement.
- `test/short-slug` for test-only changes.
- `chore/short-slug` for dependency, tooling, or maintenance work.

Use lowercase kebab-case after the slash. Examples:

```text
feat/web-light-theme
fix/storage-path-resolution
docs/defense-presentation
docs/git-workflow-guide
```

## Commits

Use Conventional Commits:

```text
type(scope): short imperative summary
```

Common types:

- `feat`: add a feature.
- `fix`: fix a bug.
- `docs`: documentation, presentation, or guide changes.
- `refactor`: restructure without intended behavior changes.
- `test`: add or update tests.
- `chore`: tooling, metadata, dependencies, or maintenance.

Examples:

```text
feat(web): add light theme toggle
fix(storage): resolve relative database path
docs(git): add branch and PR workflow
test(core): cover config path resolution
```

## Pull Requests

PR titles should follow the same format as commits:

```text
feat(web): add compact feed layout
docs(git): add workflow guide
```

Every PR body should include:

- Summary: what changed.
- Why: the problem or decision behind the change.
- Validation: commands, checks, or manual verification performed.
- Risks / Rollback: likely failure modes and how to revert.

Prefer a branch and PR even for small changes. Direct pushes to `main` should be
reserved for explicit user requests or emergency fixes.

## Staging Safety

Before staging, run:

```bash
git status -sb
```

If the working tree is mixed, stage only the intended files. Do not use blind
`git add -A` unless the full working tree is confirmed in scope.

Never commit:

- `.env`, API keys, tokens, private keys, or credentials.
- `*.db-wal`, `*.db-shm`, local SQLite runtime state, or user memory databases.
- Local logs, caches, temporary files, or generated artifacts not explicitly requested.

If a change touches code, run the fastest relevant check before pushing. For
documentation-only changes, at minimum run `git diff --check`.
