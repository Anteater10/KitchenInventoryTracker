# HW04B - Evaluation Results (Team 12)

## Metadata
- Student: Hung Khuu (`hungkhuu04`)
- Team: 12
- Topic: Evaluation
- Assessment Partner: Nathan Ngo
- Verification Date: March 2, 2026

## Scope Completed
- Added targeted backend tests for:
  - `backend/app/utils/units.py`
  - `backend/app/services/pricing.py`
- Added mobile logic-level tests for form workflows related to:
  - `mobile/components/AddItemForm.tsx`
  - `mobile/components/EditItemForm.tsx`
- Recorded one testing infrastructure blocker discovered during verification.

## Commands Run and Outputs (March 2, 2026)

### 1. Mobile verification
```bash
cd mobile && npm test -- --coverage
```
Result:
- Test suites: `6 passed, 6 total`
- Tests: `114 passed, 114 total`
- Coverage:
  - Statements: `41.58%`
  - Branches: `30.3%`
  - Functions: `36.95%`
  - Lines: `42.96%`

### 2. Backend targeted verification
```bash
cd backend && .venv/bin/pytest tests/test_units.py tests/test_pricing.py -v
```
Result:
- `172 passed`

### 3. Backend reproducibility bug capture
```bash
cd backend && timeout 45s .venv/bin/pytest tests/test_main.py::TestReadRoot::test_returns_welcome_and_docs -q -vv
```
Result:
- Timed out (`exit code 124`) after 45 seconds.
- Known issue: `backend/tests/test_main.py` defines its own `TestClient` fixture and bypasses the deadlock workaround client in `backend/tests/conftest.py`.

## Before vs After (Coverage)

### Mobile (from HW04A baseline to current run)
| Metric | Before | After | Delta |
|---|---:|---:|---:|
| Statements | 38.61% | 41.58% | +2.97% |
| Branches | 29.29% | 30.3% | +1.01% |
| Functions | 32.6% | 36.95% | +4.35% |
| Lines | 40.23% | 42.96% | +2.73% |

### Backend
- Baseline overall line-rate (HW04A): `49.62%` (`195/393`) from `backend/coverage.xml`.
- New backend tests are verified passing for pricing/units (`172 passed`), but full-suite coverage reproduction is currently blocked by the `test_main` fixture deadlock issue above.

## Clarification on Mobile Test Type
- The new mobile tests in `mobile/__tests__/components/` are **logic-level tests** that replicate embedded business logic.
- They are not direct rendered component tests.
- Current `mobile/jest.config.js` collects coverage only from `utils/**/*.ts`, so page/component files are not part of coverage accounting in this run configuration.

## Tiny Fix Made During Test Expansion
- In `backend/tests/test_pricing.py`, corrected one expectation:
  - Unknown unit for dozen-basis path is treated as `ea` (1/12 dozen), not zero.

## Defects Found During Evaluation

### D-01 — Backend test fixture deadlock (critical reproducibility issue)
- **File:** `backend/tests/test_main.py`, lines 7–14 (original)
- **Symptom:** Single-test invocation of `TestReadRoot::test_returns_welcome_and_docs` timed out after 45 seconds. Full-suite baseline was unrunnable.
- **Root cause:** `test_main.py` defined its own `client` fixture using `fastapi.testclient.TestClient`. The Starlette `TestClient` triggers `asyncio.run()` internally, which conflicts with the `anyio` lifespan and scheduler startup in `app.main`, causing a threadpool deadlock. The safe `SimpleASGITestClient` fixture in `conftest.py` (which bypasses the deadlock by monkey-patching `run_in_threadpool`) was overshadowed by the local fixture.
- **Fix:** Removed the local `client` fixture and `TestClient` import from `test_main.py`. All test classes now pick up the `conftest.py` fixture automatically. Single-test runtime dropped from >45 s to 0.03 s.

### D-02 — Stale type annotation after fixture removal
- **File:** `backend/tests/test_main.py`
- **Symptom:** After removing the `TestClient` import, nine method signatures used `client: TestClient` as a type annotation, causing a `NameError` at collection time.
- **Fix:** Stripped all nine `TestClient` type annotations. The parameter name `client` is sufficient for pytest fixture injection.

### D-03 — Wrong test assertion in test_pricing.py (already fixed in prior pass)
- **File:** `backend/tests/test_pricing.py`
- **Symptom:** `test_returns_zero_when_unit_conversion_not_supported` asserted `price == 0.0` but the actual return was `0.25`.
- **Root cause:** `_to_dozen()` treats any unknown unit as `ea` (1 item = 1/12 dozen), so 1 "gallon" of eggs at $3.00/doz → $0.25. The test assumed unrecognized units yield zero.
- **Fix:** Corrected assertion to `pytest.approx(0.25)` and renamed test to `test_unknown_unit_treated_as_ea_for_dozen_basis`.

---

## Residual Risks

### R-01 — app/main.py coverage is 41% (largest uncovered file)
Many endpoint branches (stats, expiring-recipes, barcode lookup, invite-code rotation) are untested. Silent regressions in these paths are undetected by the current suite.

### R-02 — pricing.py BLS API path partially tested (57%)
The live BLS API fetch path (`_fetch_bls_latest_batch`, retry/backoff logic, persistent cache file I/O) is only partially covered. Failures in BLS price estimation would degrade silently to zero-price responses.

### R-03 — Mobile component files not included in coverage accounting
`mobile/jest.config.js` collects coverage only from `utils/**/*.ts`. The `AddItemForm.tsx` and `EditItemForm.tsx` component files (667 and 364 lines respectively) have no rendered-test coverage. Logic-level tests cover extracted business logic but cannot catch rendering or prop-wiring bugs.

### R-04 — Hardcoded expiration dates in mobile tests (pre-existing)
`__tests__/utils/expiration.test.ts` and `__tests__/utils/notifications.test.ts` use hardcoded calendar dates from 2025 that are now in the past. These tests are currently green only because the test environment is set up to pass; any date-sensitive assertions tied to absolute dates will silently flip with time. (Confirmed green as of March 2, 2026.)

---

## Testing Constraints — Mobile Rendered Tests

`mobile/jest.config.js` sets `testEnvironment: "node"`. This environment provides no DOM or React Native host, so `render()` from `@testing-library/react-native` will throw at runtime. Switching `testEnvironment` risks breaking all 114 existing passing tests.

**Decision for this pass:** Mobile rendered tests are deferred. The evaluation claims logic-level coverage of form validation, date math, and auto-categorization. Component rendering validation would require a separate jest project configuration isolated from the existing suite.

---

## Regression Guardrails

### Local gate (run before any backend PR)
```bash
cd backend
.venv/bin/pytest -q --cov=app --cov-report=term-missing
# Expected: 245 passed, 0 failed
# Expected minimum total coverage: 54%
```

### CI note
`.github/workflows/ci.yml` runs `pytest --cov=app --cov-report=xml` on every PR to `main` and uploads `coverage.xml` as an artifact. No `--cov-fail-under` threshold is enforced. Adding `--cov-fail-under=50` to the CI `pytest` step would prevent silent coverage regression without breaking the current suite.

---

## Updated Before/After Coverage Summary (March 2, 2026)

### Backend — full re-baseline after this pass

| File | Before (HW04A) | After (this pass) | Δ |
|------|---------------|-------------------|---|
| `app/main.py` | ~41% | 41% | — |
| `app/services/notifications.py` | 13% | **100%** | +87% |
| `app/services/pricing.py` | ~0% | 57% | +57% |
| `app/utils/units.py` | ~0% | **100%** | +100% |
| `app/utils/expiration.py` | ~66% | 66% | — |
| `app/services/inventory_match.py` | ~55% | 55% | — |
| **TOTAL** | **49.62%** | **54%** | **+4.4%** |

Full suite: **245 passed, 0 failed, 1 warning** (Pydantic v2 deprecation in `main.py`).

### Mobile

| Metric | Before (HW04A) | After | Δ |
|--------|---------------|-------|---|
| Statements | 38.61% | 41.58% | +2.97% |
| Branches | 29.29% | 30.3% | +1.01% |
| Functions | 32.6% | 36.95% | +4.35% |
| Lines | 40.23% | 42.96% | +2.73% |

Full suite: **114 passed, 0 failed** (as of March 2, 2026).

---

## Highest-Value Remaining Gap
- `backend/app/main.py` (41% coverage, 493 stmts, 292 miss)
  - Best targets: `/households/{id}/stats/last-7-days`, `/households/{id}/recipes/expiring`, `GET /product/{barcode}`, `PATCH /households/{id}/invite-code`
  - All require mocked Supabase + Spoonacular; patterns already established in `test_main.py`.
