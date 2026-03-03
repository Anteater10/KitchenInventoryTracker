# Quick Task 1: HW04 Coverage Pass

**Goal:** Add targeted tests to push mobile and backend coverage up from baseline.

**Baseline:**
- Mobile: statements 38.61%, branches 29.29%, functions 32.6%, lines 40.23%
- Backend: line-rate 49.62%

---

## must_haves

truths:
- Tests must pass (no broken tests introduced)
- Tests follow existing patterns in the codebase
- No re-architecture, only additive test files

artifacts:
- backend/tests/test_units.py (new)
- backend/tests/test_pricing.py (new)
- mobile/__tests__/components/AddItemForm.test.tsx (new)
- mobile/__tests__/components/EditItemForm.test.tsx (new)

---

## Task 1: Backend — units.py tests (Quick Win)

**File:** `backend/app/utils/units.py` (67 lines, pure functions, no mocking needed)
**Test location:** `backend/tests/test_units.py`

**Functions to test:**
1. `normalize_unit()` — all 20+ unit aliases (oz, ml, cup, ea, lb, kg, etc.)
2. `to_base()` — conversion for all mass/volume/count types; edge cases (None, invalid)

**How to implement:**
- Read `backend/app/utils/units.py` to understand all aliases
- Read `backend/tests/conftest.py` for fixture patterns
- Write parametrized pytest tests covering all normalize_unit() aliases
- Write parametrized tests for to_base() conversions

---

## Task 2: Backend — pricing.py tests

**File:** `backend/app/services/pricing.py` (534 lines)
**Test location:** `backend/tests/test_pricing.py`

**Functions to test:**
1. `_normalize_name()` — whitespace/case normalization
2. `_find_bls_match()` — core matching algorithm with word overlap
3. `get_estimated_price()` — main public API (happy path + fallbacks)
4. Unit conversion helpers: `_to_dozen()`, `_to_gallon()`, `_to_lb()`, `_to_kg()`, `_to_8oz()`
5. Cache behavior (`_load_persistent_cache()` basic behavior)

**How to implement:**
- Read the full pricing.py to understand the BLS API response structure
- Mock `requests.get` for BLS API calls
- Mock `open()` / `json.load()` for cache file I/O
- Test happy path: item matches BLS entry → returns price per unit
- Test fallback: no BLS match → returns None or fallback

---

## Task 3: Mobile — AddItemForm.tsx tests

**File:** `mobile/components/AddItemForm.tsx` (667 lines)
**Test location:** `mobile/__tests__/components/AddItemForm.test.tsx`

**Behaviors to test:**
1. Renders without crash (smoke test)
2. `handleNameChange()` — sets name, triggers auto-categorization
3. Smart expiration via `applySmartExpiration()` — calls guessShelfLifeDays
4. Form validation: `canSave` — name required, quantity > 0
5. Date boundary: purchase_date <= expiration_date validation
6. Form submission: calls fetch POST to `/items` with correct body

**Mocking strategy:**
- `useAuth()` → `{ session: { access_token: 'test-token' } }`
- `fetch` → `jest.fn().mockResolvedValue({ ok: true, json: () => ({}) })`
- `DateTimePickerAndroid` → mock with `jest.mock`
- `scheduleNotificationsForItem` → `jest.fn()`
- Follow patterns from `mobile/__tests__/utils/notifications.test.ts`

---

## Task 4: Mobile — EditItemForm.tsx tests

**File:** `mobile/components/EditItemForm.tsx` (364 lines)
**Test location:** `mobile/__tests__/components/EditItemForm.test.tsx`

**Behaviors to test:**
1. Renders without crash with a pre-populated item
2. `hasChanged` memoization — detects actual edit vs. no-op
3. `canSave` validation — false when name empty or quantity <= 0
4. Date synchronization — if purchase > expiration, expiration auto-bumps
5. Form submission — calls fetch PATCH to `/items/{id}`

**Mocking strategy:**
- Same as AddItemForm: useAuth, fetch, DateTimePicker, notifications

---

## Coverage commands

**Backend:**
```bash
cd backend && python -m pytest tests/ -v --cov=app --cov-report=xml --cov-report=term-missing 2>&1 | tail -30
```

**Mobile:**
```bash
cd mobile && npx jest --coverage --coverageReporters=text 2>&1 | tail -30
```
