# HW04B - Evaluation Results (Team 12)

## Metadata
- Student: Hung Khuu (`hungkhuu04`)
- Team: 12
- Topic: Evaluation
- Assessment Partner: Nathan Ngo
- Verification Date: March 2, 2026

## Scope Completed
- Expanded backend evaluation with targeted unit/API tests for:
  - `backend/app/main.py`
  - `backend/app/services/pricing.py`
  - `backend/app/services/notifications.py`
  - `backend/app/utils/units.py`
- Kept mobile logic-level tests and added isolated rendered component tests.
- Stabilized mobile CI so rendered tests run as a separate gate.
- Removed backend Pydantic v2 deprecation usage in `main.py`.

## Commands Run and Final Outputs (March 2, 2026)

### Backend full suite + coverage
```bash
cd backend && .venv/bin/pytest -q --cov=app --cov-report=term-missing --cov-report=xml
```
Result:
- `312 passed, 0 failed`
- Total backend coverage: `91%`
- Coverage file output: `backend/coverage.xml`

### Mobile primary suite (logic-level)
```bash
cd mobile && npm run test:ci
```
Result:
- `6 passed` suites
- `114 passed, 0 failed`
- Coverage:
  - Statements: `41.58%`
  - Branches: `30.3%`
  - Functions: `36.95%`
  - Lines: `42.96%`

### Mobile rendered suite (separate Jest config)
```bash
cd mobile && npm run test:render
```
Result:
- `1 passed` suite
- `2 passed, 0 failed`

---

## Defects Found During Evaluation

### D-01 — Backend test fixture deadlock (Critical)
- **File:** `backend/tests/test_main.py` (prior state)
- **Symptom:** Targeted test invocation hung and blocked reproducible re-baseline.
- **Fix:** Removed local `TestClient` fixture and relied on safe fixture from `backend/tests/conftest.py`.
- **Outcome:** Backend re-baseline became fully runnable.

### D-02 — Stale `TestClient` type annotations (Low)
- **File:** `backend/tests/test_main.py` (prior state)
- **Symptom:** `NameError` after fixture/import cleanup.
- **Fix:** Removed stale `TestClient` type annotations.

### D-03 — Wrong assertion for unknown pricing unit (Low)
- **File:** `backend/tests/test_pricing.py` (prior state)
- **Symptom:** Unknown unit expected `0.0`; implementation treats unknown dozen-basis unit as `ea` fallback.
- **Fix:** Corrected assertion and test naming to reflect behavior.

### D-04 — Duplicate route registration (High)
- **File:** `backend/app/main.py` (prior state)
- **Symptom:** Duplicate `GET /households/{household_id}/recipes/expiring` route created unreachable dead code.
- **Fix:** Removed duplicate registration; added structural route-safety test.

### D-05 — Mobile CI misconfiguration for rendered tests (Medium)
- **Files:** `mobile/jest.config.js`, `mobile/package.json`, `.github/workflows/ci.yml`
- **Symptom:** `npm run test:ci` attempted to run rendered tests under `ts-jest`/node config and failed parse/transform.
- **Fix:** Excluded `__tests__/rendered/**` from main Jest config, added explicit `test:render` script, and added a dedicated CI step to run rendered tests separately.
- **Outcome:** Both mobile gates are now green and deterministic.

---

## Residual Risks

### R-01 — `app/main.py` still not fully covered
- Current coverage is `88%` with several error branches still untested.

### R-02 — Mobile coverage accounting excludes component/page files
- `mobile/jest.config.js` intentionally collects from `utils/**/*.ts` only.
- Rendered tests validate behavior, but component/page files are not reflected in coverage percentages.

### R-03 — Date-sensitive mobile utility tests use fixed calendar dates
- Current tests pass, but hardcoded dates can become maintenance hazards over time.

### R-04 — Backend CI threshold is conservative
- CI enforces `--cov-fail-under=75` while current backend total is `91%`.
- This still protects against regression but could be tightened later.

---

## Testing Layers Used

| Layer | What | Representative Files |
|---|---|---|
| Unit tests | Pure functions and conversions | `backend/tests/test_units.py`, `backend/tests/test_pricing.py` |
| API integration tests | Endpoint behavior with mocked external services | `backend/tests/test_main.py`, `backend/tests/test_main_extended.py` |
| Logic-level component tests | Form logic validation without rendering | `mobile/__tests__/components/AddItemForm.test.tsx`, `mobile/__tests__/components/EditItemForm.test.tsx` |
| Rendered component tests | Real `render()` + UI event assertions | `mobile/__tests__/rendered/EditItemForm.rendered.test.tsx` |
| Structural safety tests | Route registration integrity | `backend/tests/test_main_extended.py::TestRouteSafety` |

---

## Regression Guardrails

### CI guardrails
- Backend CI enforces:
  - `pytest ... --cov=app --cov-fail-under=75`
- Mobile CI now runs:
  - `npm run test:ci`
  - `npm run test:render`

### Local pre-PR gate
```bash
cd backend && .venv/bin/pytest -q --cov=app --cov-report=term-missing
# Expected: 312 passed, 0 failed; TOTAL >= 75%

cd mobile && npm run test:ci
# Expected: 114 passed, 0 failed

cd mobile && npm run test:render
# Expected: 2 passed, 0 failed
```

---

## Final Before/After Coverage Summary

### Backend

| File | HW04A Baseline | Final | Delta |
|---|---:|---:|---:|
| `app/main.py` | 41% | **88%** | +47% |
| `app/services/notifications.py` | 13% | **100%** | +87% |
| `app/services/pricing.py` | ~0% | **95%** | +95% |
| `app/utils/units.py` | ~0% | **100%** | +100% |
| `app/utils/expiration.py` | ~66% | 89% | +23% |
| `app/services/inventory_match.py` | ~55% | 81% | +26% |
| **TOTAL** | **49.62%** | **91%** | **+41.38%** |

Backend final test status: **312 passed, 0 failed**.

### Mobile

| Metric | HW04A Baseline | Final | Delta |
|---|---:|---:|---:|
| Statements | 38.61% | 41.58% | +2.97% |
| Branches | 29.29% | 30.3% | +1.01% |
| Functions | 32.6% | 36.95% | +4.35% |
| Lines | 40.23% | 42.96% | +2.73% |

Mobile final test status: **114 logic-level + 2 rendered = 116 passed tests**.

---

## HW04-B Draft Answers

### Q4 — Scope and Purpose
**Type:** Unit tests, API integration tests, rendered component tests, and structural safety tests.

**Specific problem:** The project needed a reproducible test baseline, stronger backend branch coverage in high-risk services/endpoints, and real rendered mobile behavior checks.

**Definition of Done:** Backend suite fully reproducible, major high-risk backend modules covered with meaningful branch tests, rendered mobile behavior validated in at least one real component suite, and CI guardrails preventing silent regression.

### Q5 — Main Products/Results
- Backend coverage improved from **49.62%** to **91%**.
- `main.py` improved from **41%** to **88%**.
- `pricing.py`, `notifications.py`, and `units.py` reached **95%+** or full coverage.
- Added and validated rendered mobile tests without destabilizing existing mobile test suite.
- Fixed CI/test architecture issue so logic and rendered suites run reliably.

### Q7 — Impact on Project
The project is better off now because test results are reproducible, backend risk paths are much better covered, and CI now guards both backend coverage and mobile rendered behavior. The team has a clearer quality baseline for the final project stretch instead of ad-hoc or fragile testing.
