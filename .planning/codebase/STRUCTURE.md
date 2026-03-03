# Codebase Structure

**Analysis Date:** 2026-03-02

## Directory Layout

```
team12-KIT/
├── backend/                    # Python FastAPI backend server
│   ├── app/
│   │   ├── main.py            # All endpoint definitions, lifespan management
│   │   ├── services/          # Business logic extracted from endpoints
│   │   │   ├── inventory_match.py
│   │   │   ├── notifications.py
│   │   │   └── pricing.py
│   │   └── utils/             # Helper functions (date, units)
│   │       ├── expiration.py
│   │       └── units.py
│   ├── tests/                 # Pytest test suite
│   │   ├── test_main.py
│   │   ├── test_inventory_match.py
│   │   ├── test_expiration.py
│   │   └── conftest.py
│   ├── data/                  # Static data files
│   │   └── bls_ap_item.txt
│   ├── requirements.txt        # Python dependencies
│   ├── requirements-dev.txt    # Dev dependencies
│   └── ruff.toml             # Code formatter config
├── mobile/                     # Expo React Native frontend
│   ├── app/                   # Expo Router screens (file-based routing)
│   │   ├── (auth)/            # Auth group (not shown in tabs)
│   │   │   ├── login.tsx
│   │   │   ├── signup.tsx
│   │   │   ├── confirm-email.tsx
│   │   │   └── household.tsx
│   │   ├── (tabs)/            # Tab group (bottom navigation)
│   │   │   ├── index.tsx      # Home screen
│   │   │   ├── household.tsx  # Household management
│   │   │   ├── inventory.tsx  # Inventory list/add
│   │   │   ├── recipes.tsx    # Recipe suggestions
│   │   │   ├── add.tsx        # Add item screen (internal)
│   │   │   └── _layout.tsx    # Tab bar configuration
│   │   ├── recipes/
│   │   │   └── [id].tsx       # Recipe detail screen (dynamic route)
│   │   ├── settings.tsx       # Settings screen
│   │   ├── _layout.tsx        # Root navigation setup
│   │   ├── index.tsx          # Root redirect handler
│   │   └── GestureRoot.tsx    # Gesture handler wrapper
│   ├── components/            # Reusable UI components
│   │   └── ui/               # Primitive UI components
│   │       └── icon-symbol.tsx
│   ├── context/              # React Context for state management
│   │   ├── auth-context.tsx  # Auth state, session, profile, memberships
│   │   ├── inventory-context.tsx # Inventory cache, API base URL, weekly stats
│   │   └── settings-context.tsx # User preferences
│   ├── hooks/                # Custom React hooks
│   │   ├── use-color-scheme.ts
│   │   ├── use-color-scheme.web.ts
│   │   └── use-theme-color.ts
│   ├── lib/                  # Core library utilities
│   │   └── supabase.ts       # Supabase client initialization
│   ├── types/                # TypeScript type definitions
│   │   ├── item.ts           # Item type (inferred)
│   │   └── stats.ts          # WeeklyStats type (inferred)
│   ├── utils/                # Utility functions
│   │   ├── notifications.ts
│   │   ├── notifications.native.ts
│   │   ├── barcodeProduct.ts
│   │   ├── categorization.ts
│   │   ├── categoryMapping.ts
│   │   ├── dateAddedStorage.ts
│   │   ├── defaultExpiration.ts
│   │   ├── expiration.ts
│   │   ├── inventoryView.ts
│   │   ├── settingsStorage.ts
│   │   └── style-helpers.ts
│   ├── constants/            # Static constants
│   │   └── theme.ts          # Color schemes (light/dark)
│   ├── assets/               # Static images and media
│   │   └── images/
│   ├── __tests__/            # Jest/Vitest tests
│   │   └── utils/
│   ├── package.json          # Dependencies, scripts
│   └── tsconfig.json         # TypeScript config (extends expo)
├── docs/                      # Documentation
├── team/                      # Team member directories
│   ├── sprint01/
│   ├── sprint02/
│   ├── evaluation/
│   ├── retrospectives/
│   └── hungkhuu04/
├── .planning/                 # GSD planning documents (this directory)
│   └── codebase/
├── package.json              # Root workspace (minimal)
├── README.md                 # Project overview
├── CONTRIBUTING.md           # Contribution guidelines
└── tsconfig.json            # Root TypeScript config

```

## Directory Purposes

**backend/app/:**
- Purpose: Main application code (FastAPI endpoints and services)
- Contains: Python modules for HTTP API, business logic, database queries
- Key files: `main.py` (all endpoints), services/ (domain logic), utils/ (helpers)

**backend/app/services/:**
- Purpose: Encapsulate domain-specific business logic used by endpoints
- Contains: Inventory matching, notification generation, pricing estimation
- Files: `inventory_match.py`, `notifications.py`, `pricing.py`

**backend/app/utils/:**
- Purpose: Cross-cutting utility functions
- Contains: Date/expiration calculations, unit normalization
- Files: `expiration.py`, `units.py`

**backend/tests/:**
- Purpose: Pytest test suite for backend
- Contains: Unit and integration tests
- Files: `test_main.py`, `test_inventory_match.py`, `test_expiration.py`, `conftest.py`

**mobile/app/:**
- Purpose: Expo Router screens (file-based routing)
- Contains: Auth screens, tab screens, dynamic routes
- Structure: Folders denote route groups (auth), (tabs); files = screens

**mobile/app/(auth)/:**
- Purpose: Authentication flow screens
- Contains: Login, sign-up, email confirmation, household selection
- Navigation: Not shown in bottom tabs (group prefix)

**mobile/app/(tabs)/:**
- Purpose: Main app screens shown in bottom tab bar
- Contains: Home, Household, Inventory, Recipes screens
- Tab bar setup: `_layout.tsx` defines tabs and custom center button

**mobile/components/:**
- Purpose: Reusable UI components
- Contains: Icon symbols, buttons, forms (low reuse in current codebase)

**mobile/context/:**
- Purpose: React Context providers for global state
- Contains: Authentication, inventory, settings state machines
- Key exports: `useAuth()`, `useInventory()`, `useSettings()` hooks

**mobile/hooks/:**
- Purpose: Custom React hooks
- Contains: Color scheme detection, theme utilities
- Platform-specific: `use-color-scheme.web.ts` for web, `.ts` for native

**mobile/lib/:**
- Purpose: Core library initialization and clients
- Contains: Supabase client with AsyncStorage persistence
- Key exports: `supabase` instance

**mobile/types/:**
- Purpose: Shared TypeScript type definitions
- Contains: Item, WeeklyStats, and other domain types
- Pattern: Types imported from this directory across all screens

**mobile/utils/:**
- Purpose: Utility functions for specific concerns
- Contains: Notification scheduling, barcode product lookup, categorization, storage
- No shared state: Pure functions or direct AsyncStorage calls

**team/:**
- Purpose: Team collaboration and sprint documentation
- Contains: Sprint plans, retrospectives, member work directories
- Not part of application code

**.planning/codebase/:**
- Purpose: GSD (Claude Code) analysis and planning documents
- Contains: ARCHITECTURE.md, STRUCTURE.md, CONVENTIONS.md, etc.
- Auto-generated by `/gsd:map-codebase` command

## Key File Locations

**Entry Points:**
- `mobile/app/_layout.tsx`: Root navigation and provider setup
- `mobile/app/index.tsx`: Root redirect handler
- `backend/app/main.py`: FastAPI app initialization and all endpoints

**Configuration:**
- `mobile/package.json`: Expo app config, scripts, dependencies
- `mobile/tsconfig.json`: TypeScript config (extends expo/tsconfig.base)
- `backend/requirements.txt`: Python dependencies
- `backend/ruff.toml`: Code formatting rules

**Core Logic:**
- `backend/app/services/inventory_match.py`: Recipe-to-inventory matching
- `backend/app/services/notifications.py`: Expiring item detection
- `mobile/context/auth-context.tsx`: User session management
- `mobile/context/inventory-context.tsx`: Inventory cache and API client

**Testing:**
- `backend/tests/test_main.py`: Endpoint integration tests
- `backend/tests/test_inventory_match.py`: Inventory matching tests
- `mobile/__tests__/`: Jest/Vitest test suite

## Naming Conventions

**Files:**
- Backend Python: `snake_case.py` (main.py, inventory_match.py, conftest.py)
- Mobile TypeScript: `kebab-case.tsx` for screens (login.tsx, inventory.tsx), `camelCase.ts` for utils (barcodeProduct.ts)
- React Context: `kebab-case.tsx` with `-context` suffix (auth-context.tsx)
- Expo Router: Exact naming matches route structure (index.tsx = /, [id].tsx = /:id)

**Directories:**
- Frontend folders: kebab-case (mobile/app, mobile/context, mobile/components)
- Backend folders: snake_case (backend/app/services, backend/app/utils)
- Route groups: Parentheses for grouping (auth), (tabs), not included in URLs

**Functions:**
- Backend: snake_case (get_user_id, build_inventory_totals, days_left)
- Frontend: camelCase (useAuth, fetchInventory, handleAddItem)
- React hooks: Prefix with `use` (useAuth, useColorScheme, useThemeColor)

**Types:**
- Backend: PascalCase classes (CreateHouseholdBody, NewItemBody, UpdateItemBody)
- Frontend: PascalCase interfaces (Item, WeeklyStats, Session, User)

## Where to Add New Code

**New Feature (Complex):**
- Primary code: Create service file in `backend/app/services/[feature].py` for logic, add endpoint(s) to `backend/app/main.py`
- Mobile counterpart: Add screen in `mobile/app/(tabs)/[feature].tsx` if user-facing, or context provider if it's state
- Tests: `backend/tests/test_[feature].py` for backend logic

**New Component/Module (Reusable):**
- Implementation: Create in `mobile/components/[name].tsx` for UI, or `mobile/utils/[name].ts` for logic
- Export: Add named export and use throughout app
- No service-level logic: Keep in utils, not in services layer

**New Screen (Mobile):**
- If tab-shown: Add file to `mobile/app/(tabs)/` with appropriate name
- If modal/detail: Create file in route-appropriate directory (e.g., `mobile/app/recipes/[id].tsx`)
- If auth-only: Create in `mobile/app/(auth)/`
- Register in `mobile/app/(tabs)/_layout.tsx` if tab-based

**New Endpoint (Backend):**
- Location: Add `@app.method("/path")` handler function to `backend/app/main.py`
- Logic extraction: If >50 lines, create service function in `backend/app/services/` and call from endpoint
- Validation: Use Pydantic BaseModel for request bodies
- Response format: Always return `{"ok": True/False, ...}` or JSONResponse for status

**Utilities:**
- Shared backend: Add to `backend/app/utils/` (expiration.py, units.py pattern)
- Shared mobile: Add to `mobile/utils/` with appropriate filename
- Types: Add to `mobile/types/` if shared across multiple screens

**Tests:**
- Backend: Create `backend/tests/test_[module].py` following pytest pattern
- Mobile: Create in `mobile/__tests__/[path].test.tsx` matching file structure

## Special Directories

**backend/data/:**
- Purpose: Static reference data
- Generated: No
- Committed: Yes
- Contains: bls_ap_item.txt (likely ingredient/product reference data)

**mobile/dist-web/:**
- Purpose: Build output for web export
- Generated: Yes (via `expo export --platform web`)
- Committed: No (in .gitignore)

**mobile/__tests__/:**
- Purpose: Test files (Jest/Vitest)
- Generated: No (manually created)
- Committed: Yes

**mobile/node_modules/:**
- Purpose: Installed npm packages
- Generated: Yes (via `npm install`)
- Committed: No (in .gitignore)

**backend/__pycache__/:**
- Purpose: Python bytecode cache
- Generated: Yes (automatic)
- Committed: No (in .gitignore)

---

*Structure analysis: 2026-03-02*
