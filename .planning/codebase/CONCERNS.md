# Codebase Concerns

**Analysis Date:** 2026-03-02

## Tech Debt

**Duplicate API Endpoint:**
- Issue: `/households/{household_id}/recipes/expiring` endpoint is defined twice in `backend/app/main.py` (lines 631-767 and lines 1124-1254)
- Files: `backend/app/main.py`
- Impact: Code duplication creates maintenance burden, potential for divergent behavior if one is updated without the other. Harder to debug when changes only affect one copy.
- Fix approach: Keep single canonical implementation; verify both implementations are identical, then remove duplicate. If there are subtle differences, merge logic and add test coverage for both use cases.

**Overly Permissive CORS Configuration:**
- Issue: `allow_origins=["*"]` enables Cross-Origin Resource Sharing for all domains in `backend/app/main.py` (line 91)
- Files: `backend/app/main.py` (lines 87-95)
- Impact: Opens API to CSRF attacks, unauthorized access from any website. Development comment says "DEV CORS" but no mechanism to switch for production.
- Fix approach: Replace with explicit allow list based on deployment environment. Use environment variable to control allowed origins. Example: `allow_origins=os.getenv("ALLOWED_ORIGINS", "localhost:3000").split(",")`

**Missing Input Validation on String Parameters:**
- Issue: Many endpoints accept `household_id`, `item_id`, `recipe_id` without format validation; could be used for SQL injection or traversal attacks
- Files: `backend/app/main.py` (lines 436, 631, 793, 853, 932, 984, 1028, 1091, 1124)
- Impact: If Supabase RLS (Row-Level Security) is misconfigured, malformed IDs could access unrelated data. No validation means garbage input silently fails.
- Fix approach: Add Pydantic validators for UUID format. Use `Field(..., regex="^[0-9a-f-]+$")` for ID parameters or create custom type: `from uuid import UUID`

## Known Bugs

**Duplicate Function Definition - Same Name, Slightly Different Parameters:**
- Issue: `recipes_using_expiring_inventory` defined at line 632 and 1125; parameters differ slightly (window_days default is 7 in both but function order differs)
- Symptoms: Second definition shadows first; only second one is callable via route
- Files: `backend/app/main.py`
- Trigger: Any call to `/households/{household_id}/recipes/expiring` will use second definition. First definition is dead code.
- Workaround: Remove lines 1124-1254 (duplicate). If routes were supposed to differ, rename one.

**Missing Profile Creation on Signup:**
- Issue: `auth-context.tsx` calls `ensureProfile()` after signup but `ensureProfile()` only fetches, doesn't create
- Symptoms: New users complete signup but `profiles` table may not have entry. Later queries fail when trying to set default household.
- Files: `mobile/context/auth-context.tsx` (line 85, and function at 50-51)
- Trigger: Sign up new user → try to select household → profile lookup returns null
- Workaround: Manually insert into profiles table via Supabase dashboard; will be fixed by proper signup flow

**Expired Items Notification Logic Counts Duplicates:**
- Issue: Notification service checks items at 7 days, 3 days, and 0 days separately then counts overlaps
- Symptoms: Same item counted multiple times in total count; inflates notification numbers in logs
- Files: `backend/app/services/notifications.py` (lines 147-154)
- Trigger: Item expiring in 2 days appears in both `items_3_days` and `items_7_days` lists, counted in total twice
- Workaround: None in current implementation. Metrics are cosmetic (logged only), not used by API. Disable item notifications for now if accuracy needed.

## Security Considerations

**Service Role Key Exposed in Frontend Requests:**
- Risk: Some mobile endpoints include `SUPABASE_KEY` (service role) in API calls instead of using anon key with RLS
- Files: `backend/app/main.py` (lines 814, 831, and others where service role used for client-initiated requests)
- Current mitigation: Supabase RLS policies should prevent unauthorized access. Service role key stored in `.env` on backend only (not in code).
- Recommendations:
  - Audit all calls using `SUPABASE_KEY`; replace with calls using `SUPABASE_ANON_KEY` + RLS policies
  - Add row-level security policies for all tables if not already present
  - Rotate service key if it was ever exposed in git history (check with `git log -S SUPABASE_KEY`)

**API Key Validation Only at Runtime:**
- Risk: Spoonacular API key checked only when endpoint is called; missing key not caught at startup
- Files: `backend/app/main.py` (lines 98-104, repeated pattern on 648-650, 807-809)
- Current mitigation: Returns error response to client; doesn't crash server
- Recommendations: Add startup validation in lifespan context manager to fail fast. Log warning on startup if keys missing.

**Authorization Header Not Validated for Format:**
- Risk: `get_user_headers()` at line 107 accepts any Authorization header value without format validation
- Files: `backend/app/main.py` (lines 107-119)
- Current mitigation: Bad header is passed through to Supabase which rejects it
- Recommendations: Validate header format matches Bearer token pattern: `^Bearer [a-zA-Z0-9._-]+$`

**Missing HTTPS Enforcement:**
- Risk: Backend runs with `host="0.0.0.0"` and no TLS config visible; local development may accept HTTP
- Files: `backend/app/main.py` (line 1258)
- Current mitigation: Typically reverse proxied (nginx/Vercel) in production which enforces HTTPS
- Recommendations: Add configuration for TLS in production; document proxy requirements in deployment guide

## Performance Bottlenecks

**N+1 Queries on Household Inventory Fetch:**
- Problem: Each inventory item operation may require separate calls to Supabase; no batch fetch optimization visible
- Files: `backend/app/main.py` (lines 436-454, inventory fetch; pricing logic at 571-606 calls `get_estimated_price` per item in loop)
- Cause: Pricing service called per consumed item in stats endpoint; if 100 consumed items, makes 100+ API calls to pricing cache/BLS
- Improvement path:
  - Batch pricing requests: collect all items, call pricing service once with list
  - Cache pricing results per session to avoid repeated lookups
  - Consider approximate pricing for stats (don't price individual items, use aggregate estimate)

**Blocking Pricing Lookup in Request Handler:**
- Problem: `/households/{household_id}/stats/last-7-days` calls pricing for each item synchronously (lines 584-599)
- Files: `backend/app/main.py` (lines 580-606)
- Cause: Pricing lookups may timeout or be slow; blocks entire request
- Improvement path:
  - Move pricing to background job or separate async call
  - Return stats without pricing immediately, fetch pricing separately, update UI when ready
  - Add cache/TTL so repeated stats calls reuse pricing

**Recipe Matching Algorithm has Quadratic Complexity:**
- Problem: `find_inventory_key` and similar functions iterate through keys multiple times (lines 69-86 in `backend/app/services/inventory_match.py`)
- Files: `backend/app/services/inventory_match.py` (lines 65-86)
- Cause: Word-by-word matching loops: for each ingredient name, splits words and compares to all inventory keys' words
- Improvement path:
  - Build inverted word index once, look up in O(1)
  - Cache inventory key list; reuse across recipe batches
  - Limit recipe results before matching (fetch 10 recipes, not 100, then match)

**Spoonacular API Calls on Every Recipe Request:**
- Problem: No caching of Spoonacular API results; same search query hits API each time
- Files: `backend/app/main.py` (lines 696-706, 828-838, 1184-1194)
- Cause: API calls made per request without memoization
- Improvement path:
  - Add Redis cache for recipe searches (key = ingredients string, TTL = 24 hours)
  - Cache recipe details by ID (results don't change often)
  - Consider Spoonacular response caching at BLS layer (pricing already has this pattern)

## Fragile Areas

**Expiration Date Parsing in Multiple Places Without Unified Handler:**
- Files: `backend/app/utils/expiration.py` (unified), `backend/app/services/notifications.py` (separate parsing at line 70), `backend/app/main.py` (datetime parsing at line 464)
- Why fragile: Three different ways to parse ISO dates; inconsistent error handling (one raises, others catch silently). If format changes, must fix in 3 places.
- Safe modification: Extract all date parsing to single utility function in `expiration.py`. Import and use everywhere.
- Test coverage: `backend/tests/test_main.py` has 310 lines but no explicit date parsing edge case tests. Add tests for:
  - Missing Z in ISO format
  - Invalid date strings
  - Timezone-aware vs naive dates
  - Expired dates (negative days_left)

**Unit Conversion in Pricing Service Not Fully Tested:**
- Files: `backend/app/services/pricing.py` (unit conversion at lines 112-130, 164+)
- Why fragile: `to_base()` function converts arbitrary units; if user enters typo ("Lbs" instead of "lb"), conversion fails silently. No test data for edge cases.
- Safe modification: Add comprehensive unit test for all supported unit strings. Create unit normalization that handles common misspellings.
- Test coverage: No visible test file for pricing service. Create `backend/tests/test_pricing.py` with fixtures for edge units.

**Mobile Auth Context State Machine Not Robust:**
- Files: `mobile/context/auth-context.tsx` (state at lines 68-73)
- Why fragile: Three independent state variables (`session`, `user`, `profile`) can get out of sync. If fetch fails partway, inconsistent state persists.
- Safe modification:
  - Use single state object: `{ session, user, profile, memberships }`
  - Add validation in `hydrateUser` to ensure all-or-nothing updates
  - Wrap state updates in try-finally to clear loading state even on error
- Test coverage: No tests visible for auth context. Add tests for: logout mid-profile-fetch, network timeout, invalid JWT.

**Hard-coded Shelf Life List Missing Common Items:**
- Files: `backend/app/main.py` (lines 164-179)
- Why fragile: List is incomplete; "spinach" = 5 days but "kale" missing. Users add "kale", get 365-day default (falls through).
- Safe modification: Expand list to cover 50+ common items. Consider external data source (USDA, Fallback database). Add unit tests to verify all common categories covered.
- Test coverage: `backend/tests/test_main.py` doesn't test shelf life inference. Add test: `infer_default_expiration_days("kale") should not be None`.

## Scaling Limits

**Single Scheduler Process for All Notifications:**
- Current capacity: One scheduler instance in `backend/app/main.py` (lines 44, 62-64). Runs in single uvicorn worker process.
- Limit: If multiple backend instances deployed, each runs own scheduler; notification check runs N times simultaneously (duplicate work, wasted resources).
- Scaling path:
  - Use external job queue (Celery + Redis, or pg_boss in Postgres)
  - Deploy single scheduler service separate from API workers
  - Add distributed lock to prevent multiple instances from running same job

**Pricing Cache Stored as Local JSON File:**
- Current capacity: Single file `backend/data/bls_price_cache.json` in working directory
- Limit: In container/serverless deployments, file is ephemeral; lost on restart. No distributed cache.
- Scaling path:
  - Move to Redis or database (shared across instances)
  - Use Supabase Tables for persistent cache
  - Add backup to S3 for cache restores

**Inventory Matching Done in-Memory in Request Handler:**
- Current capacity: Builds `inv_totals` dict in-memory for each request (lines 719-720, 1207-1208)
- Limit: Doesn't scale past ~10K items per household (memory, iteration time)
- Scaling path:
  - Pre-compute inventory totals in database view or background job
  - Cache totals by household_id with TTL
  - Use full-text search (Postgres FTS) for ingredient matching instead of word-by-word Python loop

## Dependencies at Risk

**APScheduler Background Scheduler Not Production-Ready:**
- Risk: APScheduler's `BackgroundScheduler` is not designed for distributed systems; state lost on process restart
- Files: `backend/app/main.py` (lines 15, 44, 52-82)
- Impact: Job scheduling can be missed if backend crashes; no audit trail of when jobs ran
- Migration plan: Replace with Supabase pgboss extension or external service like:
  - **pgboss** (serverless-friendly, Postgres-native)
  - **Bull** (Redis queue)
  - **Temporal** (enterprise workflow engine)

**Spoonacular API Free Tier Rate Limited:**
- Risk: Spoonacular free tier has 150 requests/day limit. Multiple calls per recipe search can exceed quota quickly.
- Files: All recipe endpoints in `backend/app/main.py`
- Impact: API calls fail with 401/429 once quota exhausted; breaks recipe features for users
- Migration plan:
  - Add request caching (Redis) to avoid duplicate API calls
  - Implement exponential backoff on rate limit errors
  - Monitor quota usage; alert on 80% consumption
  - Consider paid tier or alternative recipe API (Edamam, Nutritionix)

**Supabase as Single Point of Failure:**
- Risk: All user data, auth, and inventory stored in Supabase. No local fallback.
- Files: Used throughout `backend/app/main.py` and mobile app
- Impact: If Supabase is down, entire app is down; no read-only mode
- Migration plan:
  - Not necessary for early stage but plan for multi-region failover later
  - Add Supabase outage detection; gracefully degrade features
  - Document Supabase status page link for incident response

## Missing Critical Features

**No Rate Limiting on API Endpoints:**
- Problem: Any client can make unlimited requests; no protection against abuse/DDoS
- Blocks: Cannot safely deploy to public internet without rate limiting
- Current implementation: None visible
- Recommendation:
  - Add `slowapi` package for FastAPI
  - Implement per-IP limits: 100 requests/min default, 10 for auth endpoints
  - Add per-user limits: 1000 requests/day for authenticated users

**No Audit Logging for Data Mutations:**
- Problem: No record of who deleted/modified inventory items or changed household settings
- Blocks: Cannot investigate unauthorized changes or comply with data governance requirements
- Current implementation: Supabase has built-in change tracking but not exposed in app
- Recommendation:
  - Create `audit_log` table in Supabase
  - Log all POST/PUT/DELETE/PATCH operations with user_id, timestamp, old/new values
  - Expose audit trail in UI for admins

**No Offline Mode for Mobile App:**
- Problem: App requires network for all operations; no local caching of inventory
- Blocks: Cannot use app in areas with poor connectivity
- Current implementation: Uses AsyncStorage but for read-only settings, not inventory
- Recommendation:
  - Implement SQLite local database alongside Supabase
  - Cache inventory items locally
  - Sync on network reconnect with conflict resolution

## Test Coverage Gaps

**Backend: No Coverage for Error Cases:**
- What's not tested: Supabase timeouts, malformed responses, network errors, rate limiting
- Files: `backend/tests/test_main.py` (310 lines) mocks happy-path only
- Risk: Errors silently fail or crash unexpectedly in production
- Priority: **High** - Core API endpoints must handle errors gracefully
- Recommendation: Add tests for:
  - `requests.get()` raises `Timeout`
  - Supabase returns 500
  - JSON response is invalid
  - Authorization header is malformed

**Backend: Pricing Service Not Tested:**
- What's not tested: Unit conversion, BLS API failures, cache TTL expiration, concurrent calls
- Files: `backend/app/services/pricing.py` (534 lines) - no test file exists
- Risk: Pricing estimates can silently fall back to incorrect values; cache may be stale
- Priority: **High** - Pricing impacts financial accuracy
- Recommendation: Create `backend/tests/test_pricing.py` with:
  - Test each unit type (lb, gallon, dozen, 8oz)
  - Mock BLS API and test fallback behavior
  - Verify cache persistence and TTL

**Backend: Inventory Matching Logic Not Thoroughly Tested:**
- What's not tested: Fuzzy matching (partial names, typos), word-by-word matching edge cases, empty inventory
- Files: `backend/tests/test_inventory_match.py` (108 lines) - exists but sparse
- Risk: Recipe matching may fail silently for inventory items with unusual names
- Priority: **Medium** - Core feature but user can work around
- Recommendation: Expand test cases with:
  - Plural vs singular ("tomato" vs "tomatoes")
  - Abbreviated names ("tbsp" matching "tablespoon")
  - Empty/null fields

**Mobile: Auth Context State Not Tested:**
- What's not tested: Session refresh, concurrent operations, error recovery
- Files: `mobile/context/auth-context.tsx` - no test file
- Risk: Auth state corruption can lock out users
- Priority: **High** - Critical path
- Recommendation: Create tests for signup/login flow with network failures

**Mobile: Inventory UI Components Not Tested:**
- What's not tested: Item additions, edits, deletions; swipe-to-delete, search filtering, sorting
- Files: `mobile/app/(tabs)/inventory.tsx` (906 lines) - no tests
- Risk: Regressions in UI not caught; user experience breaks silently
- Priority: **Medium** - User-facing but issues caught manually in testing
- Recommendation: Add component tests using `@testing-library/react-native`

---

*Concerns audit: 2026-03-02*
