# Contributing

This project uses GitHub Actions CI for backend and mobile checks on PRs.

The goal of this guide is simple: help you avoid opening a PR that fails on basic lint/test/build checks.

## Quick Rules

1. Sync with `main` before final review (CI runs on the PR merge result, not just your branch tip).
2. Run local checks for the area you changed before pushing.
3. If you change behavior, add or update tests.
4. Keep generated artifacts and local-only files out of commits.

## One-Time Setup (Per Machine)

### Backend (Python + Ruff + Pytest)

Use any Python environment you prefer (project venv, global Python, pyenv, conda, etc.).
The only requirement is that the environment you run commands from has the backend dev dependencies installed.

```bash
cd backend
python3 -m venv .venv
. .venv/bin/activate
pip install -r requirements-dev.txt
cd ..
```

### Mobile (Expo / Jest)

```bash
cd mobile
npm install
cd ..
```

If `npm install` fails with peer dependency resolution issues while updating dependencies/lockfiles:

```bash
cd mobile
npm install --legacy-peer-deps
cd ..
```

## Before Every Push (Minimum Checks)

Run the checks for the part of the repo you changed.

### Backend Command Prefix (Choose One)

Use whichever command style matches your setup:

- Activated Python environment:
  - `ruff ...`
  - `pytest ...`
- Project venv without activating:
  - `backend/.venv/bin/ruff ...`
  - `backend/.venv/bin/pytest ...`
- Module form (works if installed in the Python you are using):
  - `python -m ruff ...`
  - `python -m pytest ...`

### If You Changed Backend Code

```bash
ruff check backend/app backend/tests
ruff format --check backend/app backend/tests
pytest -c backend/pytest.ini backend/tests
```

If Ruff format check fails:

```bash
ruff format backend/app backend/tests
ruff format --check backend/app backend/tests
```

### If You Changed Mobile Code

```bash
cd mobile
npm run lint
npm run test:ci
cd ..
```

### If You Changed Mobile UI / Routing / Build-Related Code

Also run the web export smoke build:

```bash
cd mobile
npm run build:web
cd ..
```

## Before Final PR Review / Merge (Recommended Full Checks)

Important: GitHub PR CI runs against the merge result with `main`. If your branch is behind `main`, CI can fail on code you do not see locally until you sync.

### Sync with `main`

```bash
git fetch origin main
git merge origin/main
```

If your team prefers rebasing, use rebase instead of merge.

### Run CI-Equivalent Checks Locally

#### Backend

```bash
ruff check backend/app backend/tests
ruff format --check backend/app backend/tests
pytest -c backend/pytest.ini --cov=app --cov-report=term-missing --cov-report=xml:backend/coverage.xml backend/tests
python3 -m compileall backend/app
```

#### Mobile

```bash
cd mobile
npm run lint
npm run test:ci
npm run build:web
cd ..
```

## Ruff (New Backend CI Requirement)

Ruff is used for backend linting and formatting checks in CI.

### Check (no changes)

```bash
ruff check backend/app backend/tests
ruff format --check backend/app backend/tests
```

### Auto-format

```bash
ruff format backend/app backend/tests
```

### Optional autofix for lint issues (review the diff)

```bash
ruff check --fix backend/app backend/tests
```

If you are not in an activated environment, use either:

```bash
backend/.venv/bin/ruff ...
```

or

```bash
python -m ruff ...
```

## Tests: When You Need to Add Them

Short answer: **yes, usually for behavior changes**.

### Add/Update Tests When

- You fix a bug
- You add or change backend endpoint behavior
- You change business logic or utility behavior
- You change data handling that affects runtime behavior
- You rename or change helper APIs used by code/tests

### Tests Are Usually Not Required When

- Docs-only changes
- Comment-only changes
- Pure text/copy updates
- Purely cosmetic UI changes with no logic impact

Even for refactors, existing tests should still pass.

## What Tests to Write and Where

### Backend

- API route behavior:
  - `backend/tests/test_main.py`
  - Mock external services (Supabase, Spoonacular, etc.) using existing patterns
- Pure logic/services:
  - `backend/tests/test_<module>.py`
  - Examples: `backend/tests/test_inventory_match.py`, `backend/tests/test_expiration.py`

### Mobile

- Utility/pure function changes:
  - `mobile/__tests__/utils/<file>.test.ts`
- Component/UI behavior changes:
  - `mobile/__tests__/components/<Component>.test.tsx` (create folder if needed)
- Context/hooks logic changes:
  - `mobile/__tests__/context/...`
  - `mobile/__tests__/hooks/...` (create if needed)

## Minimum Test Quality for New Logic / Bug Fixes

Try to include all three:

1. Happy path
2. Edge case
3. Regression case (what broke before)

Examples:
- A required type field was added -> update test fixtures to include it
- A helper function was renamed -> update tests to the current exported API and behavior
- A backend endpoint changed -> assert status code and response JSON shape

## CI Etiquette (Team Checklist)

1. Sync with `main` before final review.
2. Run local checks for the part you changed.
3. Fix failures locally before pushing if possible.
4. If CI fails, use the latest run logs only (older runs may be stale).
5. Keep commits focused (feature logic vs formatting/dependency changes when possible).
6. Use Draft PRs for work in progress.
7. Do not commit generated artifacts or local-only context files.

## Files You Should Not Commit

- `.coverage`
- `backend/coverage.xml`
- `mobile/coverage/`
- `mobile/dist-web/`
- `.ai/` (local agent context only)
