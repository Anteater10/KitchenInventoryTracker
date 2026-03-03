# Architecture

**Analysis Date:** 2026-03-02

## Pattern Overview

**Overall:** Monorepo with Decoupled Frontend-Backend Architecture

**Key Characteristics:**
- Expo React Native mobile frontend with expo-router for navigation
- FastAPI Python backend with service-oriented layer pattern
- Supabase as centralized database and auth provider
- External API integrations (Spoonacular for recipes, Open Food Facts for barcode lookup)
- APScheduler for background job scheduling (daily notification checks)

## Layers

**Presentation Layer (Mobile):**
- Purpose: User-facing React Native UI using expo-router with tab-based navigation
- Location: `mobile/app/(tabs)/`, `mobile/app/(auth)/`, `mobile/app/recipes/`
- Contains: Screen components (inventory.tsx, recipes.tsx, add.tsx, household.tsx, etc.), navigation setup, tab bar configuration
- Depends on: Context providers (auth, inventory, settings), Supabase client, local storage (AsyncStorage)
- Used by: Users via native app or web browser

**API Layer (Backend REST):**
- Purpose: HTTP endpoints exposing household, inventory, recipe, and item management
- Location: `backend/app/main.py` (all endpoint handlers)
- Contains: Pydantic models for request/response validation, Supabase REST API calls, external API integration
- Depends on: Services layer, Utils layer, Supabase service role, external APIs
- Used by: Mobile client via Supabase auth tokens

**Service Layer (Backend Business Logic):**
- Purpose: Domain-specific logic extracted from endpoints
- Location: `backend/app/services/`
- Key files:
  - `inventory_match.py`: Inventory-to-recipe matching, scoring, unit conversion
  - `notifications.py`: Expiring item detection, household notification grouping
  - `pricing.py`: Product price estimation via Spoonacular
- Depends on: Utils layer, Supabase client (via HTTP requests), external APIs

**Utilities Layer (Backend Helper Functions):**
- Purpose: Cross-cutting concerns (date handling, unit normalization)
- Location: `backend/app/utils/`
- Key files:
  - `expiration.py`: Date parsing, days_left calculation, expiring item filtering
  - `units.py`: Unit normalization (ea, cup, g, ml, etc.) and conversion to base units

**State Management (Mobile):**
- Purpose: Shared application state across screens
- Location: `mobile/context/`
- Key providers:
  - `auth-context.tsx`: User session, profile, household memberships
  - `inventory-context.tsx`: Household inventory items, weekly stats cache, API base URL config
  - `settings-context.tsx`: User preferences (stored in AsyncStorage)
- Depends on: Supabase client, AsyncStorage

**Data Storage (Database):**
- Purpose: Persistent data storage for all application entities
- Location: Supabase PostgreSQL (cloud-hosted)
- Tables: households, household_memberships, inventory_items, profiles (inferred from queries)

## Data Flow

**User Authentication & Household Selection:**
1. User opens app → RootLayout checks auth via Supabase
2. If no session, redirect to `/(auth)/login`
3. On sign in/sign up, AuthProvider fetches user profile and household memberships
4. User selects active household, stored in auth context
5. Redirect to home tab with activeHouseholdId set

**Inventory Management:**
1. Inventory screen queries backend `GET /households/{id}/inventory`
2. Backend fetches from Supabase `inventory_items` table with status=active
3. Mobile stores in InventoryProvider context cache
4. Add item: POST `/items` with NewItemBody (auto-infers expiration via `DEFAULT_SHELF_LIFE_DAYS`)
5. Update/delete: PUT/DELETE `/items/{id}` with user auth token
6. Items marked consumed/discarded trigger stats invalidation

**Recipe Matching & Suggestion:**
1. Recipes tab can show recipes by search or expiring items
2. **For expiring items:** GET `/households/{id}/recipes/expiring` with window_days param
   - Backend identifies expiring items within threshold using `list_expiring_items()`
   - Calls Spoonacular API to find recipes using expiring ingredients
   - Filters recipes that have sufficient household inventory via `recipe_has_sufficient_inventory()`
   - Returns results sorted by number of expiring ingredients used
3. **For ingredient search:** GET `/recipes/by-ingredients/scored`
   - Calls Spoonacular API
   - Enriches results with KIT-specific matching score combining:
     - Ingredient match ratio (70%)
     - Expiring items bonus (20-30%)
4. **Recipe details:** GET `/recipes/{id}/information` from Spoonacular

**Weekly Statistics:**
1. Home screen requests GET `/households/{id}/stats/last-7-days`
2. Backend fetches inventory items with status=consumed or discarded from past 7 days
3. Calculates:
   - Consumption count and quantity
   - Waste count, quantity, and waste_ratio
   - Most wasted category
   - Top 3 consumed items
   - Money saved estimate via pricing service
4. Mobile caches result in InventoryProvider to avoid refetch on tab navigation

**Background Notifications:**
1. On app startup, `initializeNotifications()` and `weeklySummaryNotification()` called
2. Backend has APScheduler job running daily at 9 AM
3. `check_and_notify_expiring_items()` fetches items expiring in 7/3/0 days
4. Logs notifications by household (production would send push notifications)
5. Can be manually triggered via POST `/notifications/check`

**Barcode Product Lookup:**
1. User scans barcode → GET `/product/{barcode}`
2. Backend queries Open Food Facts API
3. Returns product name, brand, image, category, ingredients, nutrition info
4. Mobile uses for quick item creation

**State Management:**
- Authentication state persists via Supabase session storage (AsyncStorage on mobile)
- Inventory context maintains in-memory cache, invalidation via statsInvalidationVersion counter
- Weekly stats cached with versioning to survive tab navigation without refetch
- Settings stored in AsyncStorage via SettingsProvider

## Key Abstractions

**Inventory Matching (Backend):**
- Purpose: Match recipe ingredients to household inventory with flexible name matching
- Examples: `find_inventory_key()`, `find_inventory_match()`, `build_inventory_totals()`
- Pattern: Name normalization + substring/word-overlap matching to handle ingredient name variations

**Recipe Scoring (Backend):**
- Purpose: Rank recipes by match quality and sustainability impact
- Examples: `enrich_findbyingredients_recipe()`, `score_and_sort_findbyingredients()`
- Pattern: Weighted score combining ingredient match (70%) + expiring items bonus (up to 30%)

**Expiration Filtering (Backend):**
- Purpose: Identify and categorize items by expiration urgency
- Examples: `list_expiring_items()`, `days_left()`, `is_expiring_soon()`
- Pattern: Date arithmetic to bucket items into 0-day (expired/today), 3-day, 7-day windows

**Unit Conversion (Backend):**
- Purpose: Normalize units across recipes and inventory for compatibility checking
- Examples: `normalize_unit()`, `to_base()` in utils/units.py
- Pattern: Three unit kinds (each/mass/volume) with base unit conversions

**API Base URL Discovery (Mobile):**
- Purpose: Auto-detect local development backend URL based on Expo manifest or fallback to production
- Location: `mobile/context/inventory-context.tsx` lines 10-26
- Pattern: Detect platform (Android vs iOS) and hostUri from Expo constants to construct API_BASE

## Entry Points

**Mobile App (Expo Router):**
- Location: `mobile/app/_layout.tsx`
- Triggers: App launch via expo-router
- Responsibilities: Initialize providers (Auth, Inventory, Settings), set up root navigation, handle auth redirects

**Backend Server (FastAPI):**
- Location: `backend/app/main.py` lines 1257-1258
- Triggers: `python -m uvicorn main:app` (development) or production deployment
- Responsibilities: CORS setup, lifespan management (scheduler startup/shutdown), mount all endpoints

**Authentication Entry:**
- Location: `mobile/app/(auth)/login.tsx` (inferred from flow)
- Triggers: User tap on login screen
- Responsibilities: Capture credentials, call Supabase auth, store session

**Root Route Handler:**
- Location: `mobile/app/index.tsx`
- Triggers: App navigates to root `/`
- Responsibilities: Check auth + household status, redirect to login or tabs

## Error Handling

**Strategy:** Layered error responses with client-side fallback

**Patterns:**
- FastAPI endpoints return `{"ok": False, "message": "...", ...}` for client-catchable errors
- JSON responses with status codes (401 for auth, 404 for not found, 502 for external API failures)
- Timeout handling: requests library with 5-10 second timeouts
- Missing env vars checked at endpoint level (Spoonacular key, Supabase credentials)
- Mobile handles network failures gracefully with console.error logging

**Specific Error Cases:**
- Missing Supabase auth: `get_user_id()` returns None, endpoint returns 401
- Missing Spoonacular API key: `require_spoonacular_key()` returns error object
- Recipe filtering failure: Returns empty results array if no recipes satisfy inventory check
- Invalid expiration date: `parse_iso_date()` returns None, item excluded from filtering

## Cross-Cutting Concerns

**Logging:**
- Backend: Python logging module configured in `main.py` lines 38-41
- Mobile: `console.log/error/warn` statements throughout contexts and components
- Scheduler jobs log at INFO level with emoji prefixes (✅, 🔔, ⚠️)

**Validation:**
- Backend: Pydantic models (`CreateHouseholdBody`, `NewItemBody`, `UpdateItemBody`) enforce schema
- Mobile: Type annotations via TypeScript (Item, WeeklyStats types)
- Unit validation: `normalize_unit()` returns None for unsupported units, caught in recipe checks

**Authentication:**
- Supabase JWT token required for household-specific endpoints
- Extracted from `authorization` header in `get_user_headers()` and `get_user_id()`
- Mobile stores session in AsyncStorage, auto-refreshes via Supabase SDK config
- Backend validates via Supabase `/auth/v1/user` endpoint

**Rate Limiting:**
- Not explicitly implemented; Supabase and external APIs apply their own limits
- Backend requests use consistent 5-10 second timeouts to prevent hangs

---

*Architecture analysis: 2026-03-02*
