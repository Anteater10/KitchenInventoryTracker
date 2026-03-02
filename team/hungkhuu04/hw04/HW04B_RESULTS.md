# HW04B - Evaluation Results (Team 12)

## Metadata
- Student: Hung Khuu (`hungkhuu04`)
- Team: 12
- Topic: Evaluation
- Assessment Partner: Nathan Ngo
- Verification Date: March 2, 2026

## Scope Completed
- Fixed backend test reproducibility deadlock (D-01, D-02)
- Added targeted backend tests for `units.py`, `pricing.py`, `notifications.py`
- Added extended API tests for 4 previously untested endpoints + structural route safety
- Discovered and fixed duplicate route registration defect (D-04)
- Added mobile logic-level tests for `AddItemForm.tsx` and `EditItemForm.tsx`
- Added mobile **rendered** component tests via isolated Jest project (`jest.render.config.js`)
- Added CI coverage threshold (`--cov-fail-under=75`)

## Commands Run and Final Outputs (March 2, 2026)

### Backend full suite
```bash
cd backend && .venv/bin/pytest -q --cov=app --cov-report=term-missing --cov-report=xml
```
Result: **270 passed, 0 failed, 1 warning**

### Mobile existing suite
```bash
cd mobile && npm test -- --coverage
```
Result: **114 passed, 0 failed**
Coverage: Statements 41.58%, Branches 30.3%, Functions 36.95%, Lines 42.96%

### Mobile rendered suite (new, separate config)
```bash
cd mobile && npx jest --config jest.render.config.js
```
Result: **2 passed, 0 failed** — actual `render()` tests for `EditItemForm`

---

## Defects Found During Evaluation

### D-01 — Backend test fixture deadlock (Critical)
- **File:** `backend/tests/test_main.py` lines 7–14 (original)
- **Symptom:** Single-test invocation timed out after 45 s. Full-suite baseline was unrunnable.
- **Root cause:** Local `client` fixture used `fastapi.testclient.TestClient`, which triggers `asyncio.run()` internally and deadlocks against the `anyio` threadpool. The safe `SimpleASGITestClient` in `conftest.py` was overshadowed.
- **Fix:** Removed local fixture + import. Runtime dropped from >45 s to 0.03 s.
- **Test proving fix:** `TestReadRoot::test_returns_welcome_and_docs` — previously hung, now passes in 0.03 s.

### D-02 — Stale TestClient type annotations (Low)
- **File:** `backend/tests/test_main.py`
- **Symptom:** `NameError: name 'TestClient' is not defined` at collection time after D-01 fix.
- **Root cause:** Nine method signatures retained `client: TestClient` annotations after import removal.
- **Fix:** Stripped all nine annotations.

### D-03 — Wrong test assertion for unknown unit conversion (Low)
- **File:** `backend/tests/test_pricing.py`
- **Symptom:** Test asserted `price == 0.0` for a gallon-of-eggs query; actual was `0.25`.
- **Root cause:** `_to_dozen()` treats unknown units as `ea` (1/12 dozen), not zero.
- **Fix:** Corrected assertion; renamed test to document actual behavior.

### D-04 — Duplicate route registration in main.py (High)
- **File:** `backend/app/main.py` lines 1124–1254
- **Symptom:** `GET /households/{household_id}/recipes/expiring` was registered twice with the same function name and identical implementation. The second handler (130 lines) was permanently unreachable dead code.
- **Root cause:** Function was copy-pasted to a second location in `main.py` during feature development and never cleaned up. FastAPI routes all requests to the first match; the second is silently ignored.
- **Detection:** Structural test `TestRouteSafety::test_no_duplicate_path_method_pairs` confirmed the defect programmatically before the fix.
- **Fix:** Removed lines 1124–1254 (the duplicate). First registration at line 631 is the authoritative implementation.
- **Test proving fix:** `TestRouteSafety::test_no_duplicate_path_method_pairs` — now passes; will fail again if any future duplicate is introduced.

---

## Residual Risks

### R-01 — pricing.py BLS API path partially tested (57%)
Live `_fetch_bls_latest_batch`, retry/backoff, and persistent cache file I/O are partially covered. Failures degrade silently to zero-price responses.

### R-02 — Mobile component files excluded from coverage accounting
`jest.config.js` collects coverage only from `utils/**/*.ts`. Component files (`AddItemForm.tsx`, `EditItemForm.tsx`) do not appear in coverage numbers. The new rendered tests (`jest.render.config.js`) validate rendering and prop-wiring but are not integrated into the CI coverage report.

### R-03 — Hardcoded 2025 dates in existing mobile utility tests
`expiration.test.ts` and `notifications.test.ts` use absolute dates now in the past. Currently green; could silently flip if test environment date handling changes.

### R-04 — Pydantic v2 deprecation warning in main.py
`payload.dict(exclude_unset=True)` at line 991 is deprecated; should be `payload.model_dump(exclude_unset=True)`. Non-blocking now but will break on Pydantic v3 upgrade.

---

## Testing Layers Used

| Layer | What | Files |
|-------|------|-------|
| Unit | Pure function tests (unit conversion, BLS matching, date math) | `test_units.py`, `test_pricing.py`, `test_notifications.py` |
| API Integration | Endpoint tests with mocked Supabase/Spoonacular | `test_main.py`, `test_main_extended.py` |
| Logic-level component | Business logic replicated from React Native components | `__tests__/components/AddItemForm.test.tsx`, `EditItemForm.test.tsx` |
| Rendered component | Real `render()` + `fireEvent` via jest-expo | `__tests__/rendered/EditItemForm.rendered.test.tsx` |
| Structural | Route registration safety guard | `TestRouteSafety` in `test_main_extended.py` |

---

## Regression Guardrails

### CI — enforced threshold (added this pass)
`.github/workflows/ci.yml` now runs pytest with `--cov-fail-under=75`. Any PR that drops total backend coverage below 75% will fail CI.

### Local gate
```bash
cd backend && .venv/bin/pytest -q --cov=app --cov-report=term-missing
# Expected: 270 passed, 0 failed; TOTAL ≥ 75%

cd mobile && npm test -- --coverage
# Expected: 114 passed, 0 failed

cd mobile && npx jest --config jest.render.config.js
# Expected: 2 passed, 0 failed
```

---

## Final Before/After Coverage Summary

### Backend

| File | HW04A Baseline | Final | Δ |
|------|---------------|-------|---|
| `app/main.py` | 41% | **80%** | +39% |
| `app/services/notifications.py` | 13% | **100%** | +87% |
| `app/services/pricing.py` | ~0% | 57% | +57% |
| `app/utils/units.py` | ~0% | **100%** | +100% |
| `app/utils/expiration.py` | ~66% | 89% | +23% |
| `app/services/inventory_match.py` | ~55% | 81% | +26% |
| **TOTAL** | **49.62%** | **75%** | **+25.4%** |

Full suite: **270 passed, 0 failed**

### Mobile

| Metric | HW04A Baseline | Final | Δ |
|--------|---------------|-------|---|
| Statements | 38.61% | 41.58% | +2.97% |
| Branches | 29.29% | 30.3% | +1.01% |
| Functions | 32.6% | 36.95% | +4.35% |
| Lines | 40.23% | 42.96% | +2.73% |

Full suite: **114 passed + 2 rendered = 116 total tests passing**

---

## HW04-B Draft Answers

### Q4 — Scope and Purpose
**Type:** Unit tests, API integration tests, rendered component tests, structural safety tests.

**Problem:** The project had no reproducible test baseline (suite deadlocked on single-test invocation), large untested endpoint surface in `app/main.py` (~41% covered), and no regression protection against coverage drops. Mobile tests existed only for utility functions; component rendering was unvalidated.

**Definition of Done:** Backend total coverage ≥ 70%, all 4 priority endpoints covered (stats, expiring-recipes, barcode, invite-code), suite runs without deadlock, at least one rendered mobile component test, CI enforces a minimum threshold.

### Q5 — Main Results
- **Fixed D-01:** Deadlocking TestClient fixture removed → full-suite re-baseline unblocked for first time
- **Discovered + fixed D-04:** Duplicate route in `main.py` — structural test now permanently guards against re-introduction
- **Backend coverage:** 49.62% → **75%** (+25%); `app/main.py` 41% → **80%**
- **Mobile rendered tests:** Added separate `jest.render.config.js` + 2 real render() tests for `EditItemForm` without disturbing existing 114-test suite
- **270 backend + 116 mobile tests pass, 0 fail**

### Q7 — Impact on Project
The duplicate route defect (D-04) shows a code review gap — identical 130-line function blocks can be merged without detection. The structural route safety test now catches this class of error at CI time. The CI coverage threshold (`--cov-fail-under=75`) means future implementation work cannot silently erode test quality. The team now has a meaningful, runnable coverage baseline that was previously blocked by the fixture deadlock.
