# External Integrations

**Analysis Date:** 2026-03-02

## APIs & External Services

**Recipe and Ingredient Matching:**
- Spoonacular API - Recipe search and ingredient-based recipe matching
  - SDK/Client: Direct HTTP requests via `requests` library
  - Auth: API key in `SPOONACULAR_API_KEY` environment variable
  - Endpoints used:
    - `/recipes/findByIngredients` - Find recipes by ingredient list
    - `/recipes/complexSearch` - Search recipes by query
    - `/recipes/{recipe_id}/information` - Get detailed recipe information
  - Rate limiting: Handled with retry logic in `backend/app/main.py`

**Product Information:**
- Open Food Facts API (OFF) - Barcode lookup and product data
  - Service: https://world.openfoodfacts.org/api/v2/product/
  - Auth: User-Agent header (timothytwu@ucsb.edu)
  - Used in: `backend/app/main.py` endpoint `/product/{barcode}`
  - Returns: Product name, brand, image, category, ingredients, nutrition info

**Pricing:**
- U.S. Bureau of Labor Statistics (BLS) API - Food price data
  - Service: https://api.bls.gov/publicAPI/v1/timeseries/data/
  - Auth: No API key required (public API)
  - Implementation: `backend/app/services/pricing.py`
  - BLS item mapping: `backend/data/bls_ap_item.txt` (local file required)
  - Features:
    - Batch API calls (up to 50 series per request)
    - Rate limit backoff (5-minute cooldown when throttled)
    - Persistent caching with 7-day TTL
    - Fallback to static prices when BLS unavailable
  - Supported bases: dozen, gallon, lb, 8oz, kg

## Data Storage

**Databases:**
- Supabase PostgreSQL (hosted PostgreSQL)
  - Connection: `SUPABASE_URL` and authentication keys
  - Client: `@supabase/supabase-js` v2.95.2
  - Tables:
    - `households` - User household groups (with invite codes)
    - `household_memberships` - User-household relationships
    - `inventory_items` - Food items tracked (with expiration dates, status)
    - `profiles` - User profile information
  - Role-based access: owner, member, viewer roles in households

**File Storage:**
- Local filesystem only - No cloud storage integration
  - Pricing cache: `backend/data/bls_price_cache.json` (persistent across runs)
  - BLS item data: `backend/data/bls_ap_item.txt` (static reference file)

**Caching:**
- In-memory Python cache (during app runtime)
- Persistent JSON cache for BLS pricing (survives server restart)
- Mobile local storage: AsyncStorage for session tokens and user preferences

## Authentication & Identity

**Auth Provider:**
- Supabase Auth - Email/password authentication
  - Implementation: `backend/app/main.py` and `mobile/context/auth-context.tsx`
  - Method: JWT tokens (stored in AsyncStorage on mobile)
  - JWT validation: Backend validates via Supabase Auth endpoint
  - Session management:
    - Mobile: Auto-refresh tokens, persistent sessions via AsyncStorage
    - Backend: Service role key for admin operations, anon key for client requests

**Authorization:**
- Role-based access control (RBAC) via household memberships
  - Roles: owner, member, viewer
  - Enforced at: Backend endpoint level via household membership checks
  - Custom invite code system: Human-readable format "KIT-XXXX"

## Monitoring & Observability

**Error Tracking:**
- None detected - Using standard Python logging

**Logs:**
- Backend: Standard Python logging to stdout/stderr
  - Configured in `backend/app/main.py` (INFO level, includes timestamp and level)
  - Log messages include scheduler status, API request errors, pricing service warnings
- Mobile: Console logging via JavaScript console
  - Supabase auth state changes logged
  - Failed profile/membership fetches logged

**Notifications:**
- Push notification infrastructure in place but logging-only
  - Scheduled daily check at 9:00 AM via APScheduler
  - Implementation: `backend/app/services/notifications.py`
  - Logs notifications for expired/expiring items grouped by household
  - Ready for push notification integration (commented in code)

## CI/CD & Deployment

**Hosting:**
- Not specified in stack - Backend expected to run on Linux container
- Mobile distributed via Expo (managed distribution)

**CI Pipeline:**
- GitHub Actions (`.github/workflows/ci.yml`)
  - Runs on: Ubuntu latest
  - Triggers: Pull requests to main, pushes to main
  - Concurrency: Cancels in-progress runs on same branch
  - Backend steps:
    - Python 3.13 setup with pip caching
    - Lint with Ruff
    - Format check with Ruff
    - Test with pytest + coverage reporting
    - Compile smoke check
    - Coverage artifact upload
  - Mobile steps:
    - Node.js 20 setup with npm caching
    - ESLint linting
    - Jest tests with coverage
    - Expo web build
    - Coverage and build artifact upload
  - Environment variables for CI:
    - `KIT_DISABLE_SCHEDULER=1` (backend)
    - `EXPO_PUBLIC_SUPABASE_URL=https://example.supabase.co` (dummy for mobile CI)
    - `EXPO_PUBLIC_SUPABASE_ANON_KEY=test-anon-key` (dummy for mobile CI)
    - `EXPO_PUBLIC_API_BASE=http://127.0.0.1:8000` (mobile CI)

**Release Pipeline:**
- `.github/workflows/release.yml` - Likely triggers on version tags (not analyzed)

## Environment Configuration

**Required env vars:**

Backend (`backend/.env`):
- `SUPABASE_URL` - Supabase project URL
- `SUPABASE_SERVICE_ROLE_KEY` - Service role key for admin API access
- `SUPABASE_ANON_KEY` - Anonymous/public API key
- `SPOONACULAR_API_KEY` - Recipe API key

Mobile (`.env` and Expo config):
- `EXPO_PUBLIC_SUPABASE_URL` - Supabase project URL (public)
- `EXPO_PUBLIC_SUPABASE_ANON_KEY` - Anonymous API key (public)
- `EXPO_PUBLIC_API_BASE` - Backend API base URL

**Secrets location:**
- Backend: `.env` file (git-ignored, created locally or via CI secrets)
- Mobile: `.env` file (git-ignored) and GitHub Actions secrets for CI
- All secret environment variables prefixed with appropriate names (API keys suffixed with `_KEY` or `_URL`)

## Webhooks & Callbacks

**Incoming:**
- Supabase Auth webhooks: Not detected in codebase
- Manual notification check: POST `/notifications/check` endpoint (for testing)

**Outgoing:**
- None detected - No outbound webhooks to third-party services
- Internal communication: Backend makes HTTP requests to:
  - Supabase REST API (data operations)
  - Spoonacular API (recipe data)
  - BLS API (pricing data)
  - Open Food Facts API (product barcode lookup)

**Scheduled Jobs:**
- APScheduler background job: Daily notification check at 9:00 AM UTC
  - Job ID: `daily_expiration_check`
  - Function: `check_and_notify_expiring_items()` from `backend/app/services/notifications.py`
  - Configurable: Can be disabled via `KIT_DISABLE_SCHEDULER` environment variable

---

*Integration audit: 2026-03-02*
