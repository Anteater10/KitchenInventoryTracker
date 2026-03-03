# Testing Patterns

**Analysis Date:** 2026-03-02

## Test Framework

**Runner (Mobile/TypeScript):**
- Framework: Jest 29.7.0
- Preset: `ts-jest` for TypeScript support
- Test environment: `node`
- Config file: `mobile/jest.config.js`

**Assertion Library (Mobile/TypeScript):**
- `jest` built-in matchers (`.toBe()`, `.toEqual()`, `.toBeNull()`, etc.)
- Testing library support: `@testing-library/react-native` 12.6.0, `@testing-library/jest-native` 5.4.3

**Run Commands (Mobile):**
```bash
npm test                    # Run all tests with TZ=UTC
npm run test:watch         # Watch mode with TZ=UTC
npm run test:ci            # CI mode with coverage, no watch (TZ=UTC)
```

**Runner (Backend/Python):**
- Framework: pytest (via `app.main` + custom fixtures)
- Config file: `backend/pytest.ini`
- Test discovery: `python_files = test_*.py`, `python_functions = test_*`
- Execution: `addopts = -v --tb=short` (verbose, short traceback)

**Run Commands (Backend):**
```bash
pytest                      # Run all tests (discovered automatically)
pytest -v --tb=short       # Verbose with short tracebacks (default)
```

## Test File Organization

**Location (Mobile):**
- Co-located in `mobile/__tests__/` directory
- Mirror structure of source: `__tests__/utils/expiration.test.ts` for `utils/expiration.ts`
- Separate directory to avoid inclusion in build output

**Location (Backend):**
- Centralized in `backend/tests/` directory
- Flat structure: `tests/test_main.py`, `tests/test_expiration.py`, `tests/conftest.py`
- All tests at same level with shared fixtures in `conftest.py`

**Naming (Mobile):**
- Pattern: `{module}.test.ts` or `{module}.test.tsx`
- Examples: `expiration.test.ts`, `defaultExpiration.test.ts`, `notifications.test.ts`

**Naming (Backend):**
- Pattern: `test_{module}.py`
- Examples: `test_main.py`, `test_expiration.py`, `test_inventory_match.py`

## Test Structure

**TypeScript/Jest - Describe/It Pattern:**

```typescript
describe("expiration utils", () => {
  describe("calculateDaysToExpiration", () => {
    beforeEach(() => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date("2025-02-19T12:00:00Z"));
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    it("returns null for undefined", () => {
      expect(calculateDaysToExpiration(undefined)).toBeNull();
    });

    it("returns 0 when expiration is today", () => {
      expect(calculateDaysToExpiration("2025-02-19T23:59:59Z")).toBe(0);
    });
  });
});
```

**Key Patterns:**
- Nested `describe` blocks for logical grouping
- `beforeEach`/`afterEach` for setup/teardown (especially timer mocking)
- `jest.useFakeTimers()` and `jest.setSystemTime()` for time-dependent tests
- Simple assertion names: "returns X when Y"

**Python/Pytest - Class-based Pattern:**

```python
class TestParseIsoDate:
    def test_returns_none_for_none(self):
        assert parse_iso_date(None) is None

    def test_parses_iso_date_string(self):
        assert parse_iso_date("2025-03-15") == date(2025, 3, 15)

    def test_returns_none_for_invalid_string(self):
        assert parse_iso_date("not-a-date") is None
        assert parse_iso_date("2025-13-45") is None
```

**Key Patterns:**
- Test classes group related tests by function
- Flat test methods (no nesting)
- Descriptive test names with underscores: `test_{expected_behavior}_{when_condition}`
- Multiple assertions allowed per test when testing edge cases
- Setup/teardown via fixtures in `conftest.py` rather than methods

## Mocking

**Framework:**
- **Mobile:** Jest built-in `jest.mock()` and `jest.spyOn()`
- **Backend:** `unittest.mock.patch()` with context managers

**Patterns (Mobile):**

```typescript
jest.mock("react-native", () => ({ Platform: { OS: "ios" } }));
jest.mock("expo-notifications", () => ({}));
jest.mock("@react-native-async-storage/async-storage", () => ({}));

import { getWarningReminderCandidate } from "../../utils/notifications.native";
```

Key characteristics:
- Mocks declared before imports
- Full module replacement with minimal implementation
- Useful for platform-specific or native modules

**Patterns (Backend):**

```python
with patch("app.main.requests.get") as mget:
    mget.return_value.status_code = 200
    mget.return_value.json.return_value = [{"id": "1"}]
    r = client.get("/health/db")
    assert r.status_code == 200
```

Key characteristics:
- Context manager pattern (`with patch(...)`)
- Mock external dependencies: `requests` library calls to Supabase/Spoonacular
- Configure return values: `.return_value.status_code`, `.json.return_value`, etc.
- Multiple patches can be nested: `with (patch(...), patch(...), ...)`

**What to Mock:**
- **Mobile:** Native modules, platform-specific APIs
- **Backend:** External HTTP calls (Supabase, Spoonacular), authentication headers, requests library
- Both: Never mock the code under test

**What NOT to Mock:**
- Pure utility functions (sort, calculation, date parsing)
- Database query builders (test against actual structure)
- Type system (no mocking types)
- Core framework code (React, FastAPI)

## Fixtures and Factories

**Test Data (Mobile):**

```typescript
function item(
  overrides: Partial<Item> & { id: string; name: string }
): Item {
  return {
    id: overrides.id,
    household_id: overrides.household_id ?? "hh1",
    name: overrides.name,
    category: overrides.category ?? "other",
    purchase_date: overrides.purchase_date ?? "2025-01-01",
    expiration_date: overrides.expiration_date ?? null,
    quantity: overrides.quantity ?? 1,
  };
}

// Usage in tests
const items: Item[] = [
  item({ id: "1", name: "C", expiration_date: "2025-03-01" }),
  item({ id: "2", name: "A", expiration_date: "2025-02-01" }),
];
```

**Location:**
- Inline factory functions in test files
- Provides type safety with overrides
- Default values simplify common cases

**Test Data (Backend):**

Located in `backend/tests/conftest.py`:

```python
@pytest.fixture
def client():
    """ASGI client for the app with a TestClient-like sync interface."""
    yield SimpleASGITestClient(app)

@pytest.fixture
def mock_requests():
    """Context manager that mocks requests.get/post/patch/delete for Supabase/Spoonacular."""
    with patch("app.main.requests") as m:
        yield m
```

**Key characteristics:**
- Custom `SimpleASGITestClient` avoids FastAPI TestClient deadlocks
- Reusable fixtures for shared setup
- Mock fixtures provide pre-configured mocking context

## Coverage

**Requirements:** Not enforced via CI threshold, but collected

**View Coverage (Mobile):**
```bash
npm run test:ci              # Coverage report in mobile/coverage/
# Open mobile/coverage/lcov-report/index.html in browser
```

**View Coverage (Backend):**
```bash
pytest --cov=app            # Run with coverage (requires pytest-cov)
# .coverage file, coverage.xml for CI
```

**Coverage Configuration:**
- Mobile `jest.config.js`: Collects from `utils/**/*.ts`, excludes `__tests__/**`
- Backend: No explicit pytest.ini config; relies on command-line flags

## Test Types

**Unit Tests (Mobile):**
- Scope: Pure utility functions, date calculations, sorting, filtering
- Files: `mobile/__tests__/utils/*.test.ts`
- Approach: No mocking, direct function calls, multiple assertions per test
- Examples: `expiration.test.ts` (calculateDaysToExpiration, getExpirationStatus), `inventoryView.test.ts` (sortItems)

**Unit Tests (Backend):**
- Scope: Pure utility functions (date parsing, weight calculation)
- Files: `backend/tests/test_expiration.py`, `backend/tests/test_inventory_match.py`
- Approach: No external mocks, direct function calls
- Examples: `parse_iso_date()`, `days_left()`, `build_inventory_index()`

**Integration Tests (Backend):**
- Scope: Full HTTP request/response lifecycle with mocked external APIs
- Files: `backend/tests/test_main.py`
- Approach: Mock Supabase/Spoonacular requests, assert endpoint behavior
- Examples: `/households` POST, `/items/{id}` PUT, `/recipes/search` GET
- Structure:
  ```python
  class TestCreateHousehold:
      def test_201_when_auth_and_supabase_success(self, client: TestClient):
          with (
              patch("app.main.get_user_id", return_value="user-123"),
              patch("app.main.requests.post") as mpost,
          ):
              mpost.return_value.status_code = 201
              mpost.return_value.json.return_value = [...]
              r = client.post("/households", json={"name": "My House"}, headers={...})
              assert r.status_code == 200
              assert r.json()["ok"] is True
  ```

**E2E Tests:**
- Not currently implemented; would require Expo/React Native testing library
- Mobile app tested manually or via Expo Go

## Common Patterns

**Async Testing (Mobile/Jest):**

No async utilities in current tests (all functions are synchronous). If async functions needed:

```typescript
it("waits for promise resolution", async () => {
  const result = await someAsyncFunction();
  expect(result).toBe(expectedValue);
});
```

**Async Testing (Backend/Pytest):**

Backend tests use custom `SimpleASGITestClient` that handles async internally:

```python
def test_get_request(self, client):
    r = client.get("/health/db")  # Internally runs asyncio
    assert r.status_code == 200
```

**Error Testing (Mobile):**

```typescript
it("returns null for invalid date string", () => {
  expect(calculateDaysToExpiration("not-a-date")).toBeNull();
  expect(calculateDaysToExpiration("")).toBeNull();
});
```

**Error Testing (Backend):**

```python
def test_returns_error_when_no_auth(self, client: TestClient):
    r = client.post(
        "/items",
        json={"household_id": "hh-1", "name": "Milk", "quantity": 1, "unit": "l"},
    )
    assert r.json().get("ok") is False
```

**Boundary Testing (Mobile):**

Tests explicitly check edge cases and boundaries:

```typescript
it("boundary: 3 is IMMEDIATE, 4 is SOON", () => {
  expect(getExpirationStatus(3)).toBe("IMMEDIATE");
  expect(getExpirationStatus(4)).toBe("SOON");
});

it("boundary: 7 is SOON, 8 is GOOD_TO_GO", () => {
  expect(getExpirationStatus(7)).toBe("SOON");
  expect(getExpirationStatus(8)).toBe("GOOD_TO_GO");
});
```

**Time/Date Mocking (Mobile):**

```typescript
beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date("2025-02-19T12:00:00Z"));
});

afterEach(() => {
  jest.useRealTimers();
});

// All tests in this describe use 2025-02-19 as "today"
it("returns 3 when expiration is 3 days away", () => {
  expect(calculateDaysToExpiration("2025-02-22")).toBe(3);
});
```

**Immutability Testing (Mobile):**

```typescript
it("does not mutate the original array", () => {
  const items: Item[] = [item({ id: "1", name: "B" }), item({ id: "2", name: "A" })];
  const copy = [...items];
  sortItems(items, "alphabet");
  expect(items).toEqual(copy);
});

it("does not mutate the original date", () => {
  const d = new Date("2025-02-19");
  addDays(d, 5);
  expect(d).toEqual(new Date("2025-02-19"));
});
```

## Test Environment Setup

**Mobile (Jest):**
- TZ=UTC enforced in all test commands to avoid timezone-related failures
- Node environment for testing pure utilities
- No special setup needed beyond npm dependencies

**Backend (Pytest):**
- Custom path setup in `conftest.py` adds backend and backend/app to `sys.path`
- Environment variables mocked:
  - `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY` → test values
  - `KIT_DISABLE_SCHEDULER=1` → prevents background job scheduler from starting
- Threadpool deadlock workaround: FastAPI routing patched to run sync in threadpool inline
- Custom `SimpleASGITestClient` avoids TestClient deadlocks in this environment

---

*Testing analysis: 2026-03-02*
