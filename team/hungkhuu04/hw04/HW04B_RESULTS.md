# HW04B - Evaluation Results (Team 12)

## Metadata
- Student: Hung Khuu (`hungkhuu04`)
- Team: 12
- Topic: Evaluation
- Assessment Partner: Siddhant(Andy) Subramanian
- Verification Date: March 8, 2026

## Scope Completed
- Expanded backend evaluation with targeted unit/API tests for:
  - `backend/app/main.py` (99% coverage, up from 41%)
  - `backend/app/api/recipes.py` (89% coverage, up from 33%)
  - `backend/app/services/pricing.py` (95% coverage)
  - `backend/app/services/notifications.py` (100% coverage)
  - `backend/app/services/categories.py` (100% coverage, previously untested)
  - `backend/app/api/account.py` (100% coverage, previously untested)
  - `backend/app/utils/units.py` (100% coverage)
- Added 9 new mobile utility test files covering 9 previously untested modules:
  - `categorization.ts`, `categoryMapping.ts`, `barcodeProduct.ts`
  - `settingsStorage.ts`, `dateAddedStorage.ts`, `notification-history.ts`
  - `ingredientMatching.ts`, `style-helpers.ts`
  - `notifications-async.test.ts` (async scheduling/cancellation functions)
- Extended existing `notifications.test.ts` with 7 additional edge case tests.
- Added backend edge case tests for `get_user_role_in_household`, `db_health`, barcode parsing, notifications exception path, and invite code generation.
- Added 14 tests for `POST /recipes/{id}/consume` endpoint covering auth, error handling, batch consumption, partial splits, earliest-expiring-first logic, unit conversion, scaling, and matched_ingredients override.
- Added 21 tests for async notification functions (`initializeNotifications`, `cancelItemNotifications`, `ensureNotificationPermissions`, `scheduleNotificationsForItem`, `weeklySummaryNotification`).
- Kept mobile logic-level tests and rendered component tests stable.
- Stabilized mobile CI so rendered tests run as a separate gate.
- Removed backend Pydantic v2 deprecation usage in `main.py`.

## Commands Run and Final Outputs (March 8, 2026)

### Backend full suite + coverage
```bash
cd backend && pytest -c pytest.ini --cov=app --cov-report=term-missing tests/
```
Result:
- `433 passed, 0 failed`
- Total backend coverage: **90%** (up from 83%, driven by new `recipes.py` consume endpoint tests)
- Key modules at near-full coverage:
  - `main.py`: **99%**
  - `api/recipes.py`: **89%** (up from 33%)
  - `services/categories.py`: **100%**
  - `services/notifications.py`: **100%**
  - `services/pricing.py`: **95%**
  - `api/account.py`: **100%**
  - `api/auth.py`: **100%**
  - `utils/units.py`: **100%**
  - `core/lifespan.py`: **100%**

### Mobile primary suite (logic-level)
```bash
cd mobile && TZ=UTC npx jest --coverage
```
Result:
- `17 passed` suites
- `289 passed, 0 failed`
- Coverage (utils):
  - Statements: **94.83%** (up from 79.81%)
  - Branches: **86.36%** (up from 75.97%)
  - Functions: **91.17%** (up from 77.94%)
  - Lines: **96.06%** (up from 80.33%)
- Files at 100% coverage: `barcodeProduct.ts`, `categorization.ts`, `categoryMapping.ts`, `defaultExpiration.ts`, `inventoryView.ts`, `mapInventoryItem.ts`, `settingsStorage.ts`, `style-helpers.ts`, `notification-history.ts`
- `notifications.native.ts` at **95%** statements / **100%** functions (up from partial pure-helper-only coverage)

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

## Testing Layers Used

| Layer | What | Representative Files |
|---|---|---|
| Unit tests | Pure functions and conversions | `backend/tests/test_units.py`, `backend/tests/test_pricing.py`, `backend/tests/test_categories.py` |
| API integration tests | Endpoint behavior with mocked external services | `backend/tests/test_main.py`, `backend/tests/test_main_extended.py`, `backend/tests/test_account.py`, `backend/tests/test_recipe_consume.py` |
| Logic-level component tests | Form logic validation without rendering | `mobile/__tests__/components/AddItemForm.test.tsx`, `mobile/__tests__/components/EditItemForm.test.tsx` |
| Mobile utility tests | AsyncStorage, pure logic, fetch mocks | `mobile/__tests__/utils/settingsStorage.test.ts`, `mobile/__tests__/utils/categorization.test.ts`, `mobile/__tests__/utils/notifications-async.test.ts` |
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
cd backend && pytest -c pytest.ini -q --cov=app --cov-report=term-missing tests/
# Expected: 433 passed, 0 failed; TOTAL >= 75%

cd mobile && TZ=UTC npx jest --coverage
# Expected: 289 passed, 0 failed

cd mobile && npm run test:render
# Expected: 2 passed, 0 failed
```

---

## Final Before/After Coverage Summary

### Backend

| File | HW04A Baseline | Final | Delta |
|---|---:|---:|---:|
| `app/main.py` | 41% | **99%** | +58% |
| `app/api/recipes.py` | 33% | **89%** | +56% |
| `app/services/notifications.py` | 13% | **100%** | +87% |
| `app/services/pricing.py` | ~0% | **95%** | +95% |
| `app/services/categories.py` | 0% | **100%** | +100% |
| `app/api/account.py` | 0% | **100%** | +100% |
| `app/api/auth.py` | 0% | **100%** | +100% |
| `app/utils/units.py` | ~0% | **100%** | +100% |
| `app/utils/expiration.py` | ~66% | 89% | +23% |
| `app/services/inventory_match.py` | ~55% | 86% | +31% |
| **TOTAL** | **49.62%** | **90%** | **+40.38%** |

Backend final test status: **433 passed, 0 failed**.

### Mobile (utils coverage)

| Metric | HW04A Baseline | Final | Delta |
|---|---:|---:|---:|
| Statements | 38.61% | **94.83%** | +56.22% |
| Branches | 29.29% | **86.36%** | +57.07% |
| Functions | 32.6% | **91.17%** | +58.57% |
| Lines | 40.23% | **96.06%** | +55.83% |

Mobile final test status: **289 logic-level + 2 rendered = 291 passed tests**.

### New Test Files Created

**Mobile (9 new files):**
- `mobile/__tests__/utils/categorization.test.ts`
- `mobile/__tests__/utils/categoryMapping.test.ts`
- `mobile/__tests__/utils/barcodeProduct.test.ts`
- `mobile/__tests__/utils/settingsStorage.test.ts`
- `mobile/__tests__/utils/dateAddedStorage.test.ts`
- `mobile/__tests__/utils/notification-history.test.ts`
- `mobile/__tests__/utils/ingredientMatching.test.ts`
- `mobile/__tests__/utils/style-helpers.test.ts`
- `mobile/__tests__/utils/notifications-async.test.ts`

**Backend (3 new files):**
- `backend/tests/test_categories.py`
- `backend/tests/test_account.py`
- `backend/tests/test_recipe_consume.py`

---
