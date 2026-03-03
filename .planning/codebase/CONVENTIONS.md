# Coding Conventions

**Analysis Date:** 2026-03-02

## Naming Patterns

**Files:**
- TypeScript/React files: kebab-case for most files (`themed-text.tsx`, `use-theme-color.ts`)
- Context providers: kebab-case with descriptive names (`auth-context.tsx`, `settings-context.tsx`, `inventory-context.tsx`)
- Test files: `test_*.py` pattern for Python, `*.test.ts` or `*.test.tsx` for TypeScript
- Utility files: camelCase with descriptive purpose (`defaultExpiration.ts`, `inventoryView.ts`, `categoryMapping.ts`)
- Python service files: snake_case (`inventory_match.py`, `notifications.py`)

**Functions:**
- JavaScript/TypeScript: camelCase for regular functions and hooks (`calculateDaysToExpiration`, `sortItems`, `getExpirationStatus`)
- Hook naming: `use*` prefix convention (`useAuth`, `useThemeColor`, `useColorScheme`)
- Python: snake_case throughout (`parse_iso_date`, `days_left`, `build_inventory_index`)
- Exported functions: same naming, clear purpose indicated in name

**Variables:**
- JavaScript: camelCase for local variables and state (`activeHouseholdId`, `displayName`, `expirationDate`)
- Type names in JavaScript: PascalCase for types (`Item`, `ItemPayload`, `Session`, `User`)
- Constants: UPPER_SNAKE_CASE in Python (`MS_PER_DAY`), ALL_CAPS in JS/TS (`UNIT_OPTIONS`)
- Private/internal: prefixed with underscore in both languages (`_norm`, `_run`, `_backend_dir`)

**Types:**
- TypeScript: PascalCase for types and interfaces (`Item`, `ExpirationStatus`, `HouseholdMembership`)
- Type aliases: descriptive names, PascalCase (`ActivePicker`, `SortKey`)
- Enum-like unions: UPPER_SNAKE_CASE values (`"EXPIRED" | "IMMEDIATE" | "SOON" | "GOOD_TO_GO"`)
- Generic type params: single uppercase letters or descriptive (`T`, `Any`)

## Code Style

**Formatting:**
- TypeScript/JavaScript: ESLint with expo config in mobile app (`eslint.config.js`)
  - Line length: No explicit maximum enforced in mobile ESLint config
  - Indentation: 2 spaces (inferred from code style)
  - Semicolons: Present in TypeScript files
- Python: Ruff formatter enforces 100-character line length
  - Target version: Python 3.13
  - Indentation: 4 spaces standard

**Linting:**
- **Mobile (TypeScript/React):** ESLint 9.38.0 with `eslint-config-expo`
  - Config: `mobile/eslint.config.js`
  - Import rules are disabled (overridden to 'off')
  - Ignores: `dist/*`
- **Backend (Python):** Ruff for format checking
  - Config: `backend/ruff.toml`
  - Selects critical rules: E9 (SyntaxError), F63 (invalid escape), F7 (syntax), F82 (undefined names)

## Import Organization

**Order (TypeScript/React):**
1. React/Framework imports (`import { createContext, useContext, ... } from "react"`)
2. External library imports (Supabase, Expo, React Navigation, etc.)
3. Type imports (`import type { Session, User } from "@supabase/supabase-js"`)
4. Internal path aliases (`import { supabase } from "@/lib/supabase"`)
5. Relative imports (rarely used, prefer path aliases)

Example from `mobile/context/auth-context.tsx`:
```typescript
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
```

**Path Aliases:**
- Mobile: `@/*` maps to root directory (defined in `mobile/tsconfig.json`)
- Allows imports like `import { useThemeColor } from "@/hooks/use-theme-color"`
- Reduces relative path complexity

## Error Handling

**Patterns (TypeScript/React):**
- Null checks with guard clauses: `if (!value) return null`
- Try-catch for async operations in contexts: wrapped in error-aware functions
- Console logging for errors: `console.error(message, error)` pattern
- Return error states: functions return `null | T` or error response objects

Example from `mobile/context/auth-context.tsx`:
```typescript
const { data, error } = await supabase.from("profiles").select(...).single();
if (error && error.code !== "PGRST116") {
  console.error("Failed to fetch profile:", error);
  return null;
}
```

**Patterns (Python/FastAPI):**
- Utility functions return `Optional[T]` with `None` for invalid/missing data
- Services return dictionaries with `ok: bool` and optional error messages
- No explicit try-catch in views; FastAPI handles exceptions automatically
- Date/time parsing returns `None` on invalid input

Example from `backend/app/utils/expiration.py`:
```python
def parse_iso_date(s: Optional[str]):
    if not s:
        return None
    try:
        return datetime.fromisoformat(s.replace("Z", "+00:00")).date()
    except Exception:
        return None
```

## Logging

**Framework:**
- **Mobile (TypeScript):** `console` (no dedicated logging framework)
  - Used for errors: `console.error("message", error)`
  - Used for info: rarely seen in main code
- **Backend (Python):** Python `logging` module configured in `app/main.py`
  - Logger instance: `logger = logging.getLogger(__name__)`
  - Format: `"%(asctime)s - %(name)s - %(levelname)s - %(message)s"`

**Patterns:**
- Mobile: Errors logged at call site; no trace logs in production code
- Backend: Informational logs for startup/shutdown (`logger.info()`)
- Backend: Scheduled job status logged at execution time

## Comments

**When to Comment:**
- Complex logic: expiration weight calculations, inventory matching rules
- Non-obvious business logic: why certain thresholds are chosen
- Date/time handling: timezone notes or edge cases
- API contract notes: parameter requirements, return value semantics

**JSDoc/TSDoc:**
- Minimal usage; inline documentation preferred
- Function-level docstrings in Python (rare)
- Inline comments in complex utility functions

Example from `mobile/utils/defaultExpiration.ts`:
```typescript
// No leading comment block; logic is self-documenting
export function guessShelfLifeDays(rawName: string): number | null {
  const name = rawName.trim().toLowerCase();
  if (!name) return null;

  const rules: Array<{ match: RegExp; days: number }> = [
    { match: /\bmilk\b|\bdairy milk\b/, days: 7 },
    // ...
  ];
}
```

Example from `backend/app/utils/expiration.py`:
```python
def is_expiring_soon(
    expiration_date: Optional[str],
    threshold_days: int = 3,
    today: Optional[date] = None,
) -> bool:
    """Return True if the given ISO `expiration_date` is within `threshold_days` from `today`.

    - Items with no valid expiration return False.
    - Expired items (days left < 0) return False.
    - Items with 0 <= days_left <= threshold_days return True.
    """
```

## Function Design

**Size:**
- Utility functions: 10-50 lines typical
- Service functions: 20-80 lines typical
- Context providers: 100-200 lines for complex state management
- No explicit maximum enforced; balance readability with functionality

**Parameters:**
- Prefer explicit parameters over options objects for simple cases
- Use type annotations everywhere (TypeScript enforces, Python optional but used)
- Functions often accept `Optional[T]` with safe defaults
- Python functions default `today=None` and compute if not provided

**Return Values:**
- Utility functions return `T | null` for optional results
- Service functions return dictionaries with `{ ok: boolean, data?: T, message?: string }`
- Context hooks throw errors if preconditions not met (React pattern)
- Database queries return empty arrays `[]` on no results (not `null`)

Example from `mobile/utils/expiration.ts`:
```typescript
export function calculateDaysToExpiration(expiration_date?: string | null): number | null {
  if (!expiration_date) return null;
  const expirationDate = new Date(expiration_date);
  if (isNaN(expirationDate.getTime())) return null;
  // ... calculation ...
  return Math.ceil(diff / MS_PER_DAY);
}
```

## Module Design

**Exports:**
- Utility modules: multiple named exports (functions, constants)
- Context modules: `ContextProvider` component + custom hook (`useAuth`, `useInventory`)
- Service modules: single default export of async function or multiple named exports
- Types modules: multiple type exports, no runtime code

Example from `mobile/types/item.ts`:
```typescript
export type Item = { ... };
export type ItemPayload = { ... };
export type ActivePicker = "purchase" | "expiration" | null;
export const UNIT_OPTIONS = [...] as const;
export type Unit = (typeof UNIT_OPTIONS)[number];
export type ExpirationStatus = "EXPIRED" | "IMMEDIATE" | "SOON" | "GOOD_TO_GO";
```

**Barrel Files:**
- Used in `mobile/app/` for route organization
- Not used for utility exports (direct imports preferred)
- Index files in `mobile/context/` and `mobile/hooks/` not common

## TypeScript Configuration

**Compiler Options:**
- Mobile: `"strict": true` enforces strict null checks
- Mobile: `"jsx": "react-jsx"` for React 19
- Mobile: `baseUrl: "."` with `paths: { "@/*": ["./*"] }` for path aliases
- Root tsconfig extends expo base with minimal overrides

## Async/Concurrency Patterns

**TypeScript/React:**
- Context providers use `async/await` for data fetching
- Effects use cleanup functions with `mounted` flag to prevent state leaks
- Callbacks wrapped in `async` when needed

Example from `mobile/context/auth-context.tsx`:
```typescript
useEffect(() => {
  let mounted = true;
  supabase.auth.getSession().then(({ data }) => {
    if (mounted) hydrateUser(data.session);
  }).catch(err => {
    if (isRefreshTokenError) {
      void supabase.auth.signOut();
      if (mounted) hydrateUser(null);
    }
  }).finally(() => {
    if (mounted) setLoading(false);
  });

  return () => {
    mounted = false;
    subscription.subscription.unsubscribe();
  };
}, []);
```

**Python/FastAPI:**
- Async context managers for lifespan management
- Background scheduler for periodic tasks
- No explicit async/await in request handlers (FastAPI runs sync in threadpool)

---

*Convention analysis: 2026-03-02*
