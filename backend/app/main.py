# backend/app/main.py - KIT Backend API
# Config, shared helpers, and core routes. Feature routes live in app.api.* routers.

from pathlib import Path
from typing import Optional, Dict, Any
from datetime import date, datetime, timezone, timedelta
import os
import random
import requests
import uvicorn
import logging
from fastapi import FastAPI, Request, HTTPException
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv
from google.oauth2 import id_token as google_id_token
from google.auth.transport import requests as google_requests
import jwt

from app.core.lifespan import create_lifespan, scheduler, _env_truthy
from app.services.pricing import get_estimated_price, prefetch_prices_for_items
from app.services.notifications import check_and_notify_expiring_items

BASE_DIR = Path(__file__).resolve().parents[1]
ENV_PATH = BASE_DIR / ".env"
load_dotenv(ENV_PATH)

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY")
SUPABASE_ANON_KEY = os.getenv("SUPABASE_ANON_KEY")
SPOONACULAR_API_KEY = os.getenv("SPOONACULAR_API_KEY")
GOOGLE_OAUTH_WEB_CLIENT_ID = os.getenv("GOOGLE_OAUTH_WEB_CLIENT_ID")
APP_JWT_SECRET = os.getenv("APP_JWT_SECRET")
APP_JWT_ALG = "HS256"
APP_JWT_EXP_MINUTES = int(os.getenv("APP_JWT_EXP_MINUTES", "60"))

APP_USERS: Dict[str, dict] = {}

INVITE_CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
DEFAULT_SHELF_LIFE_DAYS = [
    ("milk", 7),
    ("spinach", 5),
    ("lettuce", 7),
    ("yogurt", 14),
    ("egg", 21),
    ("eggs", 21),
    ("bread", 7),
    ("chicken", 2),
    ("beef", 3),
    ("fish", 2),
    ("cheese", 21),
    ("rice", 365),
    ("pasta", 365),
    ("flour", 180),
]

logging.basicConfig(
    level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s"
)
logger = logging.getLogger(__name__)


def verify_google_id_token(id_token: str) -> dict:
    """Verify a Google ID token. Validates signature, aud, iss, exp."""
    if not GOOGLE_OAUTH_WEB_CLIENT_ID:
        raise HTTPException(
            status_code=500, detail="Server misconfigured: GOOGLE_OAUTH_WEB_CLIENT_ID is not set"
        )
    try:
        payload = google_id_token.verify_oauth2_token(
            id_token,
            google_requests.Request(),
            GOOGLE_OAUTH_WEB_CLIENT_ID,
        )
    except ValueError:
        raise HTTPException(status_code=401, detail="Invalid Google ID token")
    iss = payload.get("iss")
    if iss not in {"accounts.google.com", "https://accounts.google.com"}:
        raise HTTPException(status_code=401, detail="Invalid token issuer")
    return payload


def create_app_jwt(user_id: str) -> str:
    """Issue an application JWT/session token for the given user_id."""
    if not APP_JWT_SECRET:
        raise HTTPException(
            status_code=500, detail="Server misconfigured: APP_JWT_SECRET is not set"
        )
    now = datetime.now(tz=timezone.utc)
    exp = now + timedelta(minutes=APP_JWT_EXP_MINUTES)
    claims = {
        "sub": user_id,
        "iat": int(now.timestamp()),
        "exp": int(exp.timestamp()),
        "iss": "kit-backend",
        "aud": "kit-mobile",
    }
    return jwt.encode(claims, APP_JWT_SECRET, algorithm=APP_JWT_ALG)


def require_spoonacular_key():
    if not SPOONACULAR_API_KEY:
        return {"ok": False, "message": "Missing SPOONACULAR_API_KEY in backend/.env"}
    return None


def get_user_headers(request: Request):
    auth_header = request.headers.get("authorization")
    if not auth_header:
        return None, {"ok": False, "message": "Missing Authorization header"}
    if not SUPABASE_ANON_KEY:
        return None, {"ok": False, "message": "Missing SUPABASE_ANON_KEY in backend/.env"}
    return {"apikey": SUPABASE_ANON_KEY, "Authorization": auth_header}, None


def get_user_id(request: Request) -> Optional[str]:
    """Resolve authenticated user id from JWT via Supabase Auth."""
    auth_header = request.headers.get("authorization")
    if not auth_header or not SUPABASE_URL:
        return None
    r = requests.get(
        f"{SUPABASE_URL}/auth/v1/user",
        headers={"Authorization": auth_header, "apikey": SUPABASE_ANON_KEY or ""},
        timeout=5,
    )
    if r.status_code != 200:
        return None
    try:
        data = r.json()
    except (ValueError, TypeError):
        return None
    return (data.get("id") or data.get("sub")) if isinstance(data, dict) else None


def get_user_role_in_household(user_id: str, household_id: str) -> Optional[str]:
    """Return the user's role ('owner'|'member'|'viewer') in the household, or None."""
    if not SUPABASE_KEY or not SUPABASE_URL:
        return None
    r = requests.get(
        f"{SUPABASE_URL}/rest/v1/household_memberships?household_id=eq.{household_id}&user_id=eq.{user_id}&select=role",
        headers={"apikey": SUPABASE_KEY, "Authorization": f"Bearer {SUPABASE_KEY}"},
        timeout=5,
    )
    if r.status_code != 200:
        return None
    try:
        rows = r.json()
    except (ValueError, TypeError):
        return None
    return rows[0]["role"] if isinstance(rows, list) and rows else None


def get_service_headers() -> Dict[str, str]:
    return {
        "apikey": SUPABASE_KEY or "",
        "Authorization": f"Bearer {SUPABASE_KEY}",
    }


# ── Category helpers ──────────────────────────────────────────────────────────
CATEGORY_NAME_MAX_LENGTH = 40
UNCATEGORIZED_LABEL = "Uncategorized"
LEGACY_UNCATEGORIZED_VALUES = {"", "other", "uncategorized"}
DEFAULT_CATEGORY_NAMES = ("Produce", "Protein", "Dairy", "Pantry", "Other")
DEFAULT_CATEGORY_NAMES_LOWER = {name.lower() for name in DEFAULT_CATEGORY_NAMES}


def normalize_category_name(value: Optional[str]) -> Optional[str]:
    if value is None:
        return None
    trimmed = value.strip()
    return trimmed if trimmed else None


def is_uncategorized_name(value: Optional[str]) -> bool:
    trimmed = normalize_category_name(value)
    if trimmed is None:
        return True
    return trimmed.lower() in LEGACY_UNCATEGORIZED_VALUES


def is_default_category_name(value: Optional[str]) -> bool:
    trimmed = normalize_category_name(value)
    return bool(trimmed and trimmed.lower() in DEFAULT_CATEGORY_NAMES_LOWER)


def fetch_household_categories(
    household_id: str,
) -> tuple[Optional[list[dict[str, Any]]], Optional[str]]:
    r = requests.get(
        f"{SUPABASE_URL}/rest/v1/inventory_categories",
        params={
            "household_id": f"eq.{household_id}",
            "select": "id,household_id,name",
        },
        headers=get_service_headers(),
        timeout=5,
    )
    if r.status_code != 200:
        return None, r.text
    rows = r.json()
    if not isinstance(rows, list):
        rows = []
    for row in rows:
        row["is_default"] = is_default_category_name(row.get("name"))
    rows.sort(key=lambda c: (str(c.get("name") or "").lower(), str(c.get("id") or "")))
    return rows, None


def ensure_default_categories(
    household_id: str,
) -> tuple[Optional[list[dict[str, Any]]], Optional[str]]:
    categories, fetch_error = fetch_household_categories(household_id)
    if categories is None:
        return None, fetch_error

    existing_lower = {str(c.get("name") or "").strip().lower() for c in categories if c.get("name")}
    missing = [name for name in DEFAULT_CATEGORY_NAMES if name.lower() not in existing_lower]
    if not missing:
        return categories, None

    headers = {
        **get_service_headers(),
        "Content-Type": "application/json",
        "Prefer": "return=minimal",
    }
    for default_name in missing:
        insert_r = requests.post(
            f"{SUPABASE_URL}/rest/v1/inventory_categories",
            headers=headers,
            json={"household_id": household_id, "name": default_name},
            timeout=8,
        )
        if insert_r.status_code in (200, 201, 204, 409):
            continue
        return None, insert_r.text

    return fetch_household_categories(household_id)


def decorate_items_with_category_labels(
    items: list[dict[str, Any]], categories: list[dict[str, Any]]
) -> list[dict[str, Any]]:
    id_to_name = {
        str(c.get("id")): str(c.get("name")) for c in categories if c.get("id") and c.get("name")
    }
    out: list[dict[str, Any]] = []
    for row in items:
        item = dict(row)
        category_id = item.get("category_id")
        category_name = id_to_name.get(str(category_id)) if category_id else None
        if category_name:
            item["category"] = category_name
        else:
            legacy = normalize_category_name(item.get("category"))
            item["category"] = (
                legacy if legacy and not is_uncategorized_name(legacy) else UNCATEGORIZED_LABEL
            )
            if not category_id:
                item["category_id"] = None
        out.append(item)
    return out


def resolve_item_category(
    household_id: str, category_id: Optional[str], category_name: Optional[str]
) -> tuple[Optional[str], str, Optional[JSONResponse]]:
    categories, category_fetch_error = ensure_default_categories(household_id)
    if categories is None:
        return (
            None,
            UNCATEGORIZED_LABEL,
            JSONResponse(
                status_code=500,
                content={
                    "ok": False,
                    "message": "Failed to fetch categories for this household.",
                    "detail": category_fetch_error,
                },
            ),
        )

    by_id = {
        str(c.get("id")): str(c.get("name")) for c in categories if c.get("id") and c.get("name")
    }
    by_lower_name = {
        str(c.get("name")).lower(): str(c.get("id")) for c in categories if c.get("name")
    }

    normalized_id = normalize_category_name(category_id)
    if normalized_id:
        name = by_id.get(normalized_id)
        if not name:
            return (
                None,
                UNCATEGORIZED_LABEL,
                JSONResponse(
                    status_code=400,
                    content={
                        "ok": False,
                        "message": "Selected category was not found in this household.",
                    },
                ),
            )
        return normalized_id, name, None

    normalized_name = normalize_category_name(category_name)
    if normalized_name and not is_uncategorized_name(normalized_name):
        matched_id = by_lower_name.get(normalized_name.lower())
        if matched_id:
            return matched_id, by_id[matched_id], None
        return None, UNCATEGORIZED_LABEL, None

    return None, UNCATEGORIZED_LABEL, None


def validate_category_name_input(name: str) -> tuple[Optional[str], Optional[str]]:
    trimmed = normalize_category_name(name)
    if not trimmed:
        return None, "Category name cannot be empty."
    if len(trimmed) > CATEGORY_NAME_MAX_LENGTH:
        return None, f"Category name must be {CATEGORY_NAME_MAX_LENGTH} characters or fewer."
    return trimmed, None


def generate_invite_code() -> str:
    return "KIT-" + "".join(random.choices(INVITE_CODE_CHARS, k=4))


def ensure_unique_invite_code() -> str:
    """Generate an invite_code that does not yet exist in households."""
    for _ in range(10):
        code = generate_invite_code()
        r = requests.get(
            f"{SUPABASE_URL}/rest/v1/households?invite_code=eq.{code}&select=id",
            headers={"apikey": SUPABASE_KEY, "Authorization": f"Bearer {SUPABASE_KEY}"},
            timeout=5,
        )
        if r.status_code != 200:
            continue
        try:
            existing = r.json()
            if isinstance(existing, list) and len(existing) == 0:
                return code
        except (ValueError, TypeError):
            continue
    raise RuntimeError("Could not generate unique invite code")


def infer_default_expiration_days(canonical_name: str) -> Optional[int]:
    n = (canonical_name or "").lower()
    for key, days in DEFAULT_SHELF_LIFE_DAYS:
        if key in n:
            return days
    return None


def _get_scheduler():
    return scheduler


lifespan = create_lifespan(_get_scheduler)
app = FastAPI(lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount API routers
from app.api.account import router as account_router
from app.api.auth import router as auth_router
from app.api.households import router as households_router
from app.api.items import router as items_router
from app.api.recipes import router as recipes_router
from app.api.receipts import router as receipts_router
from app.api.categories import router as categories_router

app.include_router(account_router, prefix="/account", tags=["account"])
app.include_router(auth_router, prefix="/auth", tags=["auth"])
app.include_router(households_router, prefix="/households", tags=["households"])
app.include_router(items_router, prefix="/items", tags=["items"])
app.include_router(recipes_router, prefix="/recipes", tags=["recipes"])
app.include_router(receipts_router, prefix="/receipts", tags=["receipts"])
app.include_router(categories_router, prefix="/households", tags=["categories"])


@app.get("/")
def read_root():
    return {"message": "Welcome to the KIT Backend API", "docs": "/docs", "status": "online"}


@app.get("/health/db")
def db_health():
    r = requests.get(
        f"{SUPABASE_URL}/rest/v1/households?select=id",
        headers={"apikey": SUPABASE_KEY, "Authorization": f"Bearer {SUPABASE_KEY}"},
        timeout=5,
    )
    rows = None
    if r.status_code == 200:
        try:
            data = r.json()
            rows = len(data) if isinstance(data, list) else None
        except (ValueError, TypeError):
            pass
    return {"ok": r.status_code == 200, "status": r.status_code, "rows": rows}


@app.get("/pricing/estimate")
def pricing_estimate(name: str, qty: float, unit: str = "ea"):
    """No-ZIP pricing: estimate USD value for an item."""
    try:
        return get_estimated_price(name=name, qty=qty, unit=unit)
    except Exception as e:
        logger.warning("Pricing estimate failed: %s", e)
        return {"price": 0.0, "currency": "USD"}


@app.post("/notifications/check")
def trigger_notification_check(request: Request):
    """Manually trigger a notification check (useful for testing)."""
    headers, error = get_user_headers(request)
    if error:
        return error
    try:
        result = check_and_notify_expiring_items()
        return {"ok": True, "message": "Notification check completed", "results": result}
    except Exception as e:
        logger.error("Error during notification check: %s", e)
        return {"ok": False, "message": f"Error during notification check: {str(e)}"}


@app.get("/notifications/status")
def get_notification_status():
    """Get the status of the notification scheduler."""
    jobs = scheduler.get_jobs()
    return {
        "ok": True,
        "scheduler_running": scheduler.running,
        "scheduled_jobs": [
            {
                "id": job.id,
                "name": job.name,
                "next_run": job.next_run_time.isoformat() if job.next_run_time else None,
            }
            for job in jobs
        ],
    }


OFF_URL = "https://world.openfoodfacts.org/api/v2/product/"


@app.get("/product/{barcode}")
def get_product(barcode: str):
    response = requests.get(
        f"{OFF_URL}{barcode}.json",
        headers={"User-Agent": "KIT/1.0 (timothytwu@ucsb.edu)"},
    )
    if response.status_code != 200:
        return {"error": "Failed to fetch product"}
    try:
        data = response.json()
    except (ValueError, TypeError):
        return {"error": "Failed to fetch product"}
    if not isinstance(data, dict) or data.get("status") == 0:
        return {"error": "Product not found"}
    product = data.get("product")
    if not isinstance(product, dict):
        return {"error": "Product not found"}
    return {
        "barcode": barcode,
        "name": product.get("product_name"),
        "brand": product.get("brands"),
        "image": product.get("image_url"),
        "category": product.get("categories"),
        "ingredients": product.get("ingredients_text"),
        "nutrition": {
            "calories_per_100g": product.get("nutriments", {}).get("energy-kcal_100g"),
            "protein": product.get("nutriments", {}).get("proteins_100g"),
            "fat": product.get("nutriments", {}).get("fat_100g"),
            "carbs": product.get("nutriments", {}).get("carbohydrates_100g"),
        },
    }


if __name__ == "__main__":
    uvicorn.run("app.main:app", host="0.0.0.0", port=8000, reload=True)
