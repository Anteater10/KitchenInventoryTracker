# backend/app/main.py
from fastapi import FastAPI, Request, HTTPException
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv
from pathlib import Path
import os
import random
import requests
import uvicorn
from types import SimpleNamespace
from pydantic import BaseModel, Field
from typing import Optional, Dict, Any
from datetime import date, datetime, timezone, timedelta
from contextlib import asynccontextmanager
from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.cron import CronTrigger
import logging
from app.services.inventory_match import score_and_sort_findbyingredients
from app.services.notifications import check_and_notify_expiring_items
from app.utils.expiration import list_expiring_items
from app.services.inventory_match import (
    build_inventory_totals,
    recipe_has_sufficient_inventory,
    find_inventory_key,
)
from app.services.pricing import get_estimated_price, prefetch_prices_for_items
import jwt

GOOGLE_AUTH_DEPS_INSTALLED = True


def _missing_google_verify_oauth2_token(*_args, **_kwargs):
    raise RuntimeError("Google auth dependencies are not installed on the server")


try:
    from google.oauth2 import id_token as google_id_token
    from google.auth.transport import requests as google_requests
except ModuleNotFoundError:  # pragma: no cover - dependency may be absent in lightweight test envs
    GOOGLE_AUTH_DEPS_INSTALLED = False
    google_id_token = SimpleNamespace(verify_oauth2_token=_missing_google_verify_oauth2_token)
    google_requests = SimpleNamespace(Request=lambda: object())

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


def verify_google_id_token(id_token: str) -> dict:
    """
    Verify a Google ID token using Google's public keys.
    Validates signature, aud, iss, and exp.
    """
    if not GOOGLE_OAUTH_WEB_CLIENT_ID:
        raise HTTPException(
            status_code=500,
            detail="Server misconfigured: GOOGLE_OAUTH_WEB_CLIENT_ID is not set",
        )

    if (
        not GOOGLE_AUTH_DEPS_INSTALLED
        and google_id_token.verify_oauth2_token is _missing_google_verify_oauth2_token
    ):
        raise HTTPException(
            status_code=500,
            detail="Google auth dependencies are not installed on the server",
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
    """
    Issue an application JWT/session token for the given user_id.
    """
    if not APP_JWT_SECRET:
        raise HTTPException(
            status_code=500,
            detail="Server misconfigured: APP_JWT_SECRET is not set",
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


# Configure logging
logging.basicConfig(
    level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s"
)
logger = logging.getLogger(__name__)

# Initialize scheduler
scheduler = BackgroundScheduler()


def _env_truthy(value: Optional[str]) -> bool:
    return (value or "").strip().lower() in {"1", "true", "yes", "on"}


@asynccontextmanager
async def lifespan(app: FastAPI):
    """
    Lifespan context manager for FastAPI startup/shutdown.
    Starts the notification scheduler on app startup.
    """
    scheduler_disabled = _env_truthy(os.getenv("KIT_DISABLE_SCHEDULER"))

    if scheduler_disabled:
        logger.info("KIT_DISABLE_SCHEDULER is enabled; skipping scheduler startup.")
    else:
        # Startup: Start the scheduler
        logger.info("Starting notification scheduler...")
        scheduler.start()

        # Schedule daily check at 9:00 AM (adjust timezone as needed)
        scheduler.add_job(
            check_and_notify_expiring_items,
            trigger=CronTrigger(hour=9, minute=0),  # 9:00 AM daily
            id="daily_expiration_check",
            name="Check for expiring items daily",
            replace_existing=True,
        )
        logger.info("✅ Notification scheduler started. Daily checks scheduled for 9:00 AM.")

    yield

    # Shutdown: Stop the scheduler
    if scheduler.running:
        logger.info("Shutting down notification scheduler...")
        scheduler.shutdown()
        logger.info("Notification scheduler stopped.")


app = FastAPI(lifespan=lifespan)

# DEV CORS: allow all so Expo Go / device can hit backend easily
# (For production, lock this down to your actual domains)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def require_spoonacular_key():
    if not SPOONACULAR_API_KEY:
        return {
            "ok": False,
            "message": "Missing SPOONACULAR_API_KEY in backend/.env",
        }
    return None


def get_user_headers(request: Request):
    auth_header = request.headers.get("authorization")
    if not auth_header:
        return None, {"ok": False, "message": "Missing Authorization header"}
    if not SUPABASE_ANON_KEY:
        return None, {
            "ok": False,
            "message": "Missing SUPABASE_ANON_KEY in backend/.env",
        }
    return {
        "apikey": SUPABASE_ANON_KEY,
        "Authorization": auth_header,
    }, None


def get_user_id(request: Request) -> Optional[str]:
    """Resolve authenticated user id from JWT via Supabase Auth. Returns None if missing/invalid."""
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
    data = r.json()
    return (data.get("id") or data.get("sub")) if isinstance(data, dict) else None


def get_user_role_in_household(user_id: str, household_id: str) -> Optional[str]:
    """Return the user's role ('owner'|'member'|'viewer') in the household, or None if not a member."""
    if not SUPABASE_KEY or not SUPABASE_URL:
        return None
    r = requests.get(
        f"{SUPABASE_URL}/rest/v1/household_memberships?household_id=eq.{household_id}&user_id=eq.{user_id}&select=role",
        headers={"apikey": SUPABASE_KEY, "Authorization": f"Bearer {SUPABASE_KEY}"},
        timeout=5,
    )
    if r.status_code != 200:
        return None
    rows = r.json()
    return rows[0]["role"] if rows else None


def get_service_headers() -> Dict[str, str]:
    return {
        "apikey": SUPABASE_KEY or "",
        "Authorization": f"Bearer {SUPABASE_KEY}",
    }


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


# Human-readable invite code: KIT-XXXX (uppercase letters + digits 2-9, exclude ambiguous 0/O, 1/I/L)
INVITE_CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"


def generate_invite_code() -> str:
    return "KIT-" + "".join(random.choices(INVITE_CODE_CHARS, k=4))


def ensure_unique_invite_code() -> str:
    """Generate an invite_code that does not yet exist in households. Retries on collision."""
    for _ in range(10):
        code = generate_invite_code()
        r = requests.get(
            f"{SUPABASE_URL}/rest/v1/households?invite_code=eq.{code}&select=id",
            headers={
                "apikey": SUPABASE_KEY,
                "Authorization": f"Bearer {SUPABASE_KEY}",
            },
            timeout=5,
        )
        if r.status_code == 200 and len(r.json()) == 0:
            return code
    raise RuntimeError("Could not generate unique invite code")


# --- Default expiration inference ---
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


def infer_default_expiration_days(canonical_name: str) -> Optional[int]:
    n = (canonical_name or "").lower()
    for key, days in DEFAULT_SHELF_LIFE_DAYS:
        if key in n:
            return days
    return None


@app.get("/")
def read_root():
    return {
        "message": "Welcome to the KIT Backend API",
        "docs": "/docs",
        "status": "online",
    }


@app.get("/health/db")
def db_health():
    r = requests.get(
        f"{SUPABASE_URL}/rest/v1/households?select=id",
        headers={
            "apikey": SUPABASE_KEY,
            "Authorization": f"Bearer {SUPABASE_KEY}",
        },
        timeout=5,
    )
    return {
        "ok": r.status_code == 200,
        "status": r.status_code,
        "rows": len(r.json()) if r.status_code == 200 else None,
    }


class GoogleAuthRequest(BaseModel):
    id_token: str = Field(..., min_length=10)


@app.post("/auth/google")
def auth_with_google(payload: GoogleAuthRequest, request: Request):
    """
    Exchange a Google ID token for an application JWT.
    - Verifies Google ID token (signature, aud, iss, exp)
    - Creates or retrieves a user using the sub claim
    - Returns an app JWT/session token
    """

    if os.getenv("KIT_REQUIRE_HTTPS", "1") == "1":
        scheme = request.url.scheme
        forwarded_proto = request.headers.get("x-forwarded-proto")
        if scheme != "https" and forwarded_proto != "https":
            raise HTTPException(status_code=403, detail="HTTPS is required")

    # verify Google ID token
    token_payload = verify_google_id_token(payload.id_token)

    sub = token_payload.get("sub")
    if not sub:
        raise HTTPException(status_code=401, detail="Missing sub claim in ID token")

    email = token_payload.get("email")
    name = token_payload.get("name") or email or "Google User"
    picture = token_payload.get("picture")

    # create/retreive user by sub
    user = APP_USERS.get(sub)
    is_new = False
    if user is None:
        is_new = True
        user = {
            "id": sub,
            "email": email,
            "name": name,
            "picture": picture,
            "created_at": datetime.now(tz=timezone.utc).isoformat(),
        }
        APP_USERS[sub] = user

    # issue application JWT/session token
    app_jwt = create_app_jwt(user_id=sub)

    return {
        "ok": True,
        "is_new_user": is_new,
        "user": user,
        "token": app_jwt,
        "token_type": "bearer",
        "expires_in_minutes": APP_JWT_EXP_MINUTES,
    }


class CreateHouseholdBody(BaseModel):
    name: str = Field(..., min_length=1)


@app.post("/households")
def create_household(payload: CreateHouseholdBody, request: Request):
    """Create a household and an owner membership. Returns the new household with a unique invite_code."""
    if not SUPABASE_KEY:
        return {"ok": False, "message": "Backend missing SUPABASE_SERVICE_ROLE_KEY"}
    user_id = get_user_id(request)
    if not user_id:
        return JSONResponse(
            status_code=401,
            content={"ok": False, "message": "Missing or invalid authorization"},
        )
    try:
        invite_code = ensure_unique_invite_code()
    except RuntimeError as e:
        return JSONResponse(status_code=500, content={"ok": False, "message": str(e)})
    name = payload.name.strip()
    insert_household = {
        "name": name,
        "created_by": user_id,
        "invite_code": invite_code,
    }
    r = requests.post(
        f"{SUPABASE_URL}/rest/v1/households",
        headers={
            "apikey": SUPABASE_KEY,
            "Authorization": f"Bearer {SUPABASE_KEY}",
            "Content-Type": "application/json",
            "Prefer": "return=representation",
        },
        json=insert_household,
        timeout=8,
    )
    if r.status_code not in (200, 201):
        return {
            "ok": False,
            "message": "Failed to create household",
            "supabase_status": r.status_code,
            "supabase_error": r.text,
        }
    rows = r.json()
    household = rows[0] if isinstance(rows, list) and rows else rows
    household_id = household.get("id")
    if not household_id:
        return {"ok": False, "message": "Household created but no id returned"}
    member_r = requests.post(
        f"{SUPABASE_URL}/rest/v1/household_memberships",
        headers={
            "apikey": SUPABASE_KEY,
            "Authorization": f"Bearer {SUPABASE_KEY}",
            "Content-Type": "application/json",
            "Prefer": "return=minimal",
        },
        json={
            "household_id": household_id,
            "user_id": user_id,
            "role": "owner",
        },
        timeout=8,
    )
    if member_r.status_code not in (200, 201, 204):
        return {
            "ok": False,
            "message": "Household created but failed to add owner membership",
            "household_id": household_id,
            "supabase_status": member_r.status_code,
        }
    return {
        "ok": True,
        "message": f'Household "{household.get("name") or name}" created successfully.',
        "household": household,
    }


class JoinHouseholdBody(BaseModel):
    invite_code: str = Field(..., min_length=1)


@app.post("/households/join")
def join_household(payload: JoinHouseholdBody, request: Request):
    """Join a household by invite code. Adds the current user as a member."""
    user_id = get_user_id(request)
    if not user_id:
        return JSONResponse(
            status_code=401,
            content={"ok": False, "message": "Missing or invalid authorization"},
        )
    if not SUPABASE_KEY:
        return JSONResponse(
            status_code=500,
            content={
                "ok": False,
                "message": "Backend missing SUPABASE_SERVICE_ROLE_KEY",
            },
        )
    code = payload.invite_code.strip().upper()
    r = requests.get(
        f"{SUPABASE_URL}/rest/v1/households?invite_code=eq.{code}&select=id,name",
        headers={
            "apikey": SUPABASE_KEY,
            "Authorization": f"Bearer {SUPABASE_KEY}",
        },
        timeout=5,
    )
    if r.status_code != 200:
        return {
            "ok": False,
            "message": "Failed to look up household",
            "status": r.status_code,
        }
    rows = r.json()
    if not rows:
        return JSONResponse(
            status_code=404,
            content={"ok": False, "message": "Invalid or expired invite code"},
        )
    household = rows[0]
    household_id = household["id"]
    member_r = requests.post(
        f"{SUPABASE_URL}/rest/v1/household_memberships",
        headers={
            "apikey": SUPABASE_KEY,
            "Authorization": f"Bearer {SUPABASE_KEY}",
            "Content-Type": "application/json",
            "Prefer": "return=minimal",
        },
        json={"household_id": household_id, "user_id": user_id, "role": "member"},
        timeout=8,
    )
    if member_r.status_code in (200, 201, 204):
        return {
            "ok": True,
            "message": f'You joined household "{household.get("name", "").strip() or "this household"}".',
            "household": household,
        }
    if member_r.status_code == 409:
        return JSONResponse(
            status_code=409,
            content={
                "ok": False,
                "message": "You are already a member of this household",
            },
        )
    return {
        "ok": False,
        "message": "Failed to join household",
        "supabase_status": member_r.status_code,
        "supabase_error": member_r.text,
    }


@app.patch("/households/{household_id}/invite-code")
def generate_household_invite_code(household_id: str, request: Request):
    """Generate an invite code for an existing household that has none. Caller must be a member."""
    user_id = get_user_id(request)
    if not user_id:
        return JSONResponse(
            status_code=401,
            content={"ok": False, "message": "Missing or invalid authorization"},
        )
    if not SUPABASE_KEY:
        return JSONResponse(
            status_code=500,
            content={
                "ok": False,
                "message": "Backend missing SUPABASE_SERVICE_ROLE_KEY",
            },
        )
    # Check user is a member of this household
    mem_r = requests.get(
        f"{SUPABASE_URL}/rest/v1/household_memberships?household_id=eq.{household_id}&user_id=eq.{user_id}&select=household_id",
        headers={
            "apikey": SUPABASE_KEY,
            "Authorization": f"Bearer {SUPABASE_KEY}",
        },
        timeout=5,
    )
    if mem_r.status_code != 200 or len(mem_r.json()) == 0:
        return JSONResponse(
            status_code=403,
            content={"ok": False, "message": "You are not a member of this household"},
        )
    # Get current household (invite_code)
    h_r = requests.get(
        f"{SUPABASE_URL}/rest/v1/households?id=eq.{household_id}&select=id,name,invite_code",
        headers={
            "apikey": SUPABASE_KEY,
            "Authorization": f"Bearer {SUPABASE_KEY}",
        },
        timeout=5,
    )
    if h_r.status_code != 200 or len(h_r.json()) == 0:
        return JSONResponse(
            status_code=404, content={"ok": False, "message": "Household not found"}
        )
    household = h_r.json()[0]
    existing_invite = household.get("invite_code")
    if existing_invite:
        return {
            "ok": True,
            "message": "Invite code already exists for this household.",
            "household": household,
            "invite_code": existing_invite,
        }
    try:
        invite_code = ensure_unique_invite_code()
    except RuntimeError as e:
        return JSONResponse(status_code=500, content={"ok": False, "message": str(e)})
    patch_r = requests.patch(
        f"{SUPABASE_URL}/rest/v1/households?id=eq.{household_id}",
        headers={
            "apikey": SUPABASE_KEY,
            "Authorization": f"Bearer {SUPABASE_KEY}",
            "Content-Type": "application/json",
            "Prefer": "return=representation",
        },
        json={"invite_code": invite_code},
        timeout=8,
    )
    if patch_r.status_code != 200:
        return {
            "ok": False,
            "message": "Failed to set invite code",
            "supabase_status": patch_r.status_code,
            "supabase_error": patch_r.text,
        }
    updated = patch_r.json()
    out = updated[0] if isinstance(updated, list) and updated else updated
    return {
        "ok": True,
        "message": "Invite code created successfully.",
        "household": out,
        "invite_code": invite_code,
    }


@app.delete("/households/{household_id}")
def delete_household(household_id: str, request: Request):
    """Delete a household. Only the owner may do this."""
    user_id = get_user_id(request)
    if not user_id:
        return JSONResponse(
            status_code=401, content={"ok": False, "message": "Missing or invalid authorization"}
        )
    if not SUPABASE_KEY:
        return JSONResponse(
            status_code=500,
            content={"ok": False, "message": "Backend missing SUPABASE_SERVICE_ROLE_KEY"},
        )

    role = get_user_role_in_household(user_id, household_id)
    if role != "owner":
        return JSONResponse(
            status_code=403,
            content={"ok": False, "message": "Only the owner can delete this household."},
        )

    h_r = requests.get(
        f"{SUPABASE_URL}/rest/v1/households?id=eq.{household_id}&select=id",
        headers={"apikey": SUPABASE_KEY, "Authorization": f"Bearer {SUPABASE_KEY}"},
        timeout=5,
    )
    if h_r.status_code != 200 or not h_r.json():
        return JSONResponse(
            status_code=404, content={"ok": False, "message": "Household not found."}
        )

    # Delete memberships first, then the household row
    requests.delete(
        f"{SUPABASE_URL}/rest/v1/household_memberships?household_id=eq.{household_id}",
        headers={
            "apikey": SUPABASE_KEY,
            "Authorization": f"Bearer {SUPABASE_KEY}",
            "Prefer": "return=minimal",
        },
        timeout=8,
    )
    del_r = requests.delete(
        f"{SUPABASE_URL}/rest/v1/households?id=eq.{household_id}",
        headers={
            "apikey": SUPABASE_KEY,
            "Authorization": f"Bearer {SUPABASE_KEY}",
            "Prefer": "return=minimal",
        },
        timeout=8,
    )
    if del_r.status_code not in (200, 204):
        return JSONResponse(
            status_code=500, content={"ok": False, "message": "Failed to delete household."}
        )
    return {"ok": True, "message": "Household deleted successfully."}


@app.post("/households/{household_id}/leave")
def leave_household(household_id: str, request: Request):
    """Leave a household. Owners must transfer ownership first."""
    user_id = get_user_id(request)
    if not user_id:
        return JSONResponse(
            status_code=401, content={"ok": False, "message": "Missing or invalid authorization"}
        )
    if not SUPABASE_KEY:
        return JSONResponse(
            status_code=500,
            content={"ok": False, "message": "Backend missing SUPABASE_SERVICE_ROLE_KEY"},
        )

    role = get_user_role_in_household(user_id, household_id)
    if role is None:
        return JSONResponse(
            status_code=404,
            content={"ok": False, "message": "You are not a member of this household."},
        )
    if role == "owner":
        return JSONResponse(
            status_code=403,
            content={"ok": False, "message": "Transfer ownership to another member first."},
        )

    del_r = requests.delete(
        f"{SUPABASE_URL}/rest/v1/household_memberships?household_id=eq.{household_id}&user_id=eq.{user_id}",
        headers={
            "apikey": SUPABASE_KEY,
            "Authorization": f"Bearer {SUPABASE_KEY}",
            "Prefer": "return=minimal",
        },
        timeout=8,
    )
    if del_r.status_code not in (200, 204):
        return JSONResponse(
            status_code=500, content={"ok": False, "message": "Failed to leave household."}
        )
    return {"ok": True, "message": "You have left the household."}


@app.get("/households/{household_id}/inventory")
def get_household_inventory(household_id: str, request: Request):
    headers, error = get_user_headers(request)
    if error:
        return error
    r = requests.get(
        f"{SUPABASE_URL}/rest/v1/inventory_items?household_id=eq.{household_id}&status=eq.active",
        headers=headers,
        timeout=5,
    )

    if r.status_code != 200:
        return {
            "ok": False,
            "error": "Failed to fetch inventory",
            "status": r.status_code,
        }
    raw_rows = r.json()
    rows = raw_rows if isinstance(raw_rows, list) else []
    categories, categories_error = fetch_household_categories(household_id)
    if categories is None:
        logger.warning(
            "Unable to fetch categories while listing inventory for household %s: %s",
            household_id,
            categories_error,
        )
        categories = []
    items = decorate_items_with_category_labels(rows, categories)
    return {"ok": True, "household_id": household_id, "items": items}


class CategoryBody(BaseModel):
    name: str = Field(..., min_length=1)


@app.get("/households/{household_id}/categories")
def list_household_categories(household_id: str, request: Request):
    user_id = get_user_id(request)
    if not user_id:
        return JSONResponse(
            status_code=401,
            content={"ok": False, "message": "Missing or invalid authorization"},
        )

    role = get_user_role_in_household(user_id, household_id)
    if role is None:
        return JSONResponse(
            status_code=403,
            content={"ok": False, "message": "You are not a member of this household."},
        )

    categories, categories_error = ensure_default_categories(household_id)
    if categories is None:
        return JSONResponse(
            status_code=500,
            content={
                "ok": False,
                "message": "Failed to fetch categories.",
                "detail": categories_error,
            },
        )

    return {"ok": True, "household_id": household_id, "categories": categories}


@app.post("/households/{household_id}/categories")
def create_household_category(household_id: str, payload: CategoryBody, request: Request):
    user_id = get_user_id(request)
    if not user_id:
        return JSONResponse(
            status_code=401,
            content={"ok": False, "message": "Missing or invalid authorization"},
        )

    role = get_user_role_in_household(user_id, household_id)
    if role not in ("owner", "member"):
        return JSONResponse(
            status_code=403,
            content={"ok": False, "message": "Viewers cannot manage categories."},
        )

    name, err = validate_category_name_input(payload.name)
    if err:
        return JSONResponse(status_code=400, content={"ok": False, "message": err})
    if is_default_category_name(name):
        return JSONResponse(
            status_code=409,
            content={
                "ok": False,
                "message": "Default category names are reserved and always available.",
            },
        )

    categories, categories_error = ensure_default_categories(household_id)
    if categories is None:
        return JSONResponse(
            status_code=500,
            content={
                "ok": False,
                "message": "Failed to fetch existing categories.",
                "detail": categories_error,
            },
        )
    lower = name.lower()
    if any(str(c.get("name") or "").lower() == lower for c in categories):
        return JSONResponse(
            status_code=409,
            content={"ok": False, "message": "A category with this name already exists."},
        )

    r = requests.post(
        f"{SUPABASE_URL}/rest/v1/inventory_categories",
        headers={
            **get_service_headers(),
            "Content-Type": "application/json",
            "Prefer": "return=representation",
        },
        json={"household_id": household_id, "name": name},
        timeout=8,
    )
    if r.status_code not in (200, 201):
        return JSONResponse(
            status_code=500,
            content={
                "ok": False,
                "message": "Failed to create category.",
                "supabase_status": r.status_code,
                "supabase_error": r.text,
            },
        )

    created = r.json()[0]
    created["is_default"] = is_default_category_name(created.get("name"))
    return {
        "ok": True,
        "message": f'Category "{created.get("name") or name}" created.',
        "category": created,
    }


@app.put("/households/{household_id}/categories/{category_id}")
def rename_household_category(
    household_id: str, category_id: str, payload: CategoryBody, request: Request
):
    user_id = get_user_id(request)
    if not user_id:
        return JSONResponse(
            status_code=401,
            content={"ok": False, "message": "Missing or invalid authorization"},
        )

    role = get_user_role_in_household(user_id, household_id)
    if role not in ("owner", "member"):
        return JSONResponse(
            status_code=403,
            content={"ok": False, "message": "Viewers cannot manage categories."},
        )

    name, err = validate_category_name_input(payload.name)
    if err:
        return JSONResponse(status_code=400, content={"ok": False, "message": err})

    category_check = requests.get(
        f"{SUPABASE_URL}/rest/v1/inventory_categories",
        params={"id": f"eq.{category_id}", "select": "id,household_id,name"},
        headers=get_service_headers(),
        timeout=5,
    )
    if category_check.status_code != 200:
        return JSONResponse(
            status_code=500,
            content={
                "ok": False,
                "message": "Failed to validate category.",
                "detail": category_check.text,
            },
        )
    category_rows = category_check.json()
    rows = category_rows if isinstance(category_rows, list) else []
    if not rows or rows[0].get("household_id") != household_id:
        return JSONResponse(
            status_code=404, content={"ok": False, "message": "Category not found."}
        )
    if is_default_category_name(rows[0].get("name")):
        return JSONResponse(
            status_code=403,
            content={"ok": False, "message": "Default categories cannot be renamed."},
        )

    if is_default_category_name(name):
        return JSONResponse(
            status_code=409,
            content={
                "ok": False,
                "message": "Default category names are reserved and always available.",
            },
        )

    categories, categories_error = ensure_default_categories(household_id)
    if categories is None:
        return JSONResponse(
            status_code=500,
            content={
                "ok": False,
                "message": "Failed to fetch existing categories.",
                "detail": categories_error,
            },
        )
    lower = name.lower()
    if any(
        str(c.get("name") or "").lower() == lower and str(c.get("id")) != category_id
        for c in categories
    ):
        return JSONResponse(
            status_code=409,
            content={"ok": False, "message": "A category with this name already exists."},
        )

    r = requests.patch(
        f"{SUPABASE_URL}/rest/v1/inventory_categories",
        params={"id": f"eq.{category_id}"},
        headers={
            **get_service_headers(),
            "Content-Type": "application/json",
            "Prefer": "return=representation",
        },
        json={"name": name},
        timeout=8,
    )
    if r.status_code != 200:
        return JSONResponse(
            status_code=500,
            content={
                "ok": False,
                "message": "Failed to rename category.",
                "supabase_status": r.status_code,
                "supabase_error": r.text,
            },
        )

    updated = r.json()[0]
    updated["is_default"] = is_default_category_name(updated.get("name"))
    return {
        "ok": True,
        "message": f'Category renamed to "{updated.get("name") or name}".',
        "category": updated,
    }


@app.delete("/households/{household_id}/categories/{category_id}")
def delete_household_category(household_id: str, category_id: str, request: Request):
    user_id = get_user_id(request)
    if not user_id:
        return JSONResponse(
            status_code=401,
            content={"ok": False, "message": "Missing or invalid authorization"},
        )

    role = get_user_role_in_household(user_id, household_id)
    if role not in ("owner", "member"):
        return JSONResponse(
            status_code=403,
            content={"ok": False, "message": "Viewers cannot manage categories."},
        )

    category_check = requests.get(
        f"{SUPABASE_URL}/rest/v1/inventory_categories",
        params={"id": f"eq.{category_id}", "select": "id,household_id,name"},
        headers=get_service_headers(),
        timeout=5,
    )
    if category_check.status_code != 200:
        return JSONResponse(
            status_code=500,
            content={
                "ok": False,
                "message": "Failed to validate category.",
                "detail": category_check.text,
            },
        )
    category_rows = category_check.json()
    rows = category_rows if isinstance(category_rows, list) else []
    if not rows or rows[0].get("household_id") != household_id:
        return JSONResponse(
            status_code=404, content={"ok": False, "message": "Category not found."}
        )
    if is_default_category_name(rows[0].get("name")):
        return JSONResponse(
            status_code=403,
            content={"ok": False, "message": "Default categories cannot be deleted."},
        )

    reassigned = requests.patch(
        f"{SUPABASE_URL}/rest/v1/inventory_items",
        params={"household_id": f"eq.{household_id}", "category_id": f"eq.{category_id}"},
        headers={
            **get_service_headers(),
            "Content-Type": "application/json",
            "Prefer": "return=representation",
        },
        json={"category_id": None, "category": UNCATEGORIZED_LABEL},
        timeout=8,
    )
    if reassigned.status_code != 200:
        return JSONResponse(
            status_code=500,
            content={
                "ok": False,
                "message": "Failed to reassign items for deleted category.",
                "supabase_status": reassigned.status_code,
                "supabase_error": reassigned.text,
            },
        )

    reassigned_raw = reassigned.json()
    reassigned_rows = reassigned_raw if isinstance(reassigned_raw, list) else []

    delete_r = requests.delete(
        f"{SUPABASE_URL}/rest/v1/inventory_categories",
        params={"id": f"eq.{category_id}"},
        headers={**get_service_headers(), "Prefer": "return=minimal"},
        timeout=8,
    )
    if delete_r.status_code not in (200, 204):
        return JSONResponse(
            status_code=500,
            content={
                "ok": False,
                "message": "Failed to delete category.",
                "supabase_status": delete_r.status_code,
                "supabase_error": delete_r.text,
            },
        )

    category_name = str(rows[0].get("name") or "").strip() or "Category"
    return {
        "ok": True,
        "message": f'Category "{category_name}" deleted. {len(reassigned_rows)} item(s) moved to Uncategorized.',
        "deleted_id": category_id,
        "reassigned_items": len(reassigned_rows),
    }


@app.get("/households/{household_id}/stats/last-7-days")
def get_household_stats_last_7_days(household_id: str, request: Request):
    """Return 7-day consumption and waste statistics for a household. Data grouped by status."""
    headers, error = get_user_headers(request)
    if error:
        return error

    seven_days_ago = (datetime.now() - timedelta(days=7)).strftime("%Y-%m-%dT%H:%M:%S")
    try:
        r = requests.get(
            f"{SUPABASE_URL}/rest/v1/inventory_items"
            f"?household_id=eq.{household_id}"
            f"&status=in.(consumed,discarded)"
            f"&updated_at=gte.{seven_days_ago}"
            f"&select=id,status,quantity,unit,canonical_name,display_name,created_at,updated_at",
            headers=headers,
            timeout=5,
        )
    except requests.RequestException as e:
        return JSONResponse(
            status_code=502,
            content={
                "ok": False,
                "error": "Failed to reach database",
                "message": str(e),
            },
        )

    if r.status_code != 200:
        return JSONResponse(
            status_code=r.status_code if r.status_code >= 400 else 502,
            content={
                "ok": False,
                "error": "Failed to fetch stats",
                "status": r.status_code,
                "detail": r.text[:500] if r.text else None,
            },
        )

    try:
        raw = r.json()
    except ValueError:
        return JSONResponse(
            status_code=502,
            content={
                "ok": False,
                "error": "Invalid response from database",
                "message": "Response was not JSON",
            },
        )
    rows = raw if isinstance(raw, list) else []

    consumed = [x for x in rows if x.get("status") == "consumed"]
    discarded = [x for x in rows if x.get("status") == "discarded"]

    consumed_count = len(consumed)
    consumed_qty = sum(float(x.get("quantity") or 0) for x in consumed)
    discarded_count = len(discarded)
    discarded_qty = sum(float(x.get("quantity") or 0) for x in discarded)

    total_removed = consumed_qty + discarded_qty
    waste_ratio = (discarded_qty / total_removed) if total_removed > 0 else 0.0

    def most_common_unit(items: list) -> str:
        if not items:
            return "ea"
        units = [x.get("unit") or "ea" for x in items]
        return max(set(units), key=units.count)

    most_wasted = None
    if discarded:
        by_cat: dict[str, list] = {}
        for x in discarded:
            cat = (x.get("canonical_name") or "").strip() or "unknown"
            by_cat.setdefault(cat, []).append(x)
        best_cat = max(
            by_cat.keys(),
            key=lambda c: sum(float(x.get("quantity") or 0) for x in by_cat[c]),
        )
        best_items = by_cat[best_cat]
        best_qty = sum(float(x.get("quantity") or 0) for x in best_items)
        best_unit = most_common_unit(best_items)
        display = (best_items[0].get("display_name") or best_cat).strip()
        if not display:
            display = best_cat.title()
        else:
            display = display.title()
        most_wasted = {
            "canonical_name": best_cat,
            "display_name": display,
            "quantity": best_qty,
            "unit": best_unit,
            "message": f"You wasted {best_qty} {best_unit} of {display} this week",
        }

    # Top 3 consumed (saved from expiring) by quantity per category
    top_consumed: list[dict] = []
    if consumed:
        consumed_by_cat: dict[str, list] = {}
        for x in consumed:
            cat = (x.get("canonical_name") or "").strip() or "unknown"
            consumed_by_cat.setdefault(cat, []).append(x)
        sorted_cats = sorted(
            consumed_by_cat.keys(),
            key=lambda c: sum(float(x.get("quantity") or 0) for x in consumed_by_cat[c]),
            reverse=True,
        )
        for cat in sorted_cats[:3]:
            items = consumed_by_cat[cat]
            qty = sum(float(x.get("quantity") or 0) for x in items)
            unit = most_common_unit(items)
            display = (items[0].get("display_name") or cat).strip() or cat.title()
            top_consumed.append({"display_name": display, "quantity": qty, "unit": unit})

    # Top 3 discarded by quantity per category (for "avoid overbuying" tips)
    top_discarded: list[dict] = []
    if discarded:
        discarded_by_cat: dict[str, list] = {}
        for x in discarded:
            cat = (x.get("canonical_name") or "").strip() or "unknown"
            discarded_by_cat.setdefault(cat, []).append(x)
        sorted_discarded_cats = sorted(
            discarded_by_cat.keys(),
            key=lambda c: sum(float(x.get("quantity") or 0) for x in discarded_by_cat[c]),
            reverse=True,
        )
        for cat in sorted_discarded_cats[:3]:
            cat_items = discarded_by_cat[cat]
            qty = sum(float(x.get("quantity") or 0) for x in cat_items)
            unit = most_common_unit(cat_items)
            display = (cat_items[0].get("display_name") or cat).strip() or cat.title()
            top_discarded.append({"display_name": display, "quantity": qty, "unit": unit})

    # Quickly consumed: items consumed within 2 days of being added (for "consider buying more")
    quickly_consumed: list[dict] = []
    if consumed:
        try:
            quick_threshold_days = 2
            quick_items: list[dict] = []
            for x in consumed:
                created_s = x.get("created_at")
                updated_s = x.get("updated_at")
                if not created_s or not updated_s:
                    continue
                try:
                    created = datetime.fromisoformat(created_s.replace("Z", "+00:00"))
                    updated = datetime.fromisoformat(updated_s.replace("Z", "+00:00"))
                    if created.tzinfo:
                        created = created.replace(tzinfo=None)
                    if updated.tzinfo:
                        updated = updated.replace(tzinfo=None)
                    days_in_inventory = (updated - created).days
                    if days_in_inventory <= quick_threshold_days:
                        quick_items.append(x)
                except (ValueError, TypeError):
                    continue
            if quick_items:
                quick_by_cat: dict[str, list] = {}
                for x in quick_items:
                    cat = (x.get("canonical_name") or "").strip() or "unknown"
                    quick_by_cat.setdefault(cat, []).append(x)
                sorted_quick_cats = sorted(
                    quick_by_cat.keys(),
                    key=lambda c: sum(float(x.get("quantity") or 0) for x in quick_by_cat[c]),
                    reverse=True,
                )
                for cat in sorted_quick_cats[:3]:
                    cat_items = quick_by_cat[cat]
                    qty = sum(float(x.get("quantity") or 0) for x in cat_items)
                    unit = most_common_unit(cat_items)
                    display = (cat_items[0].get("display_name") or cat).strip() or cat.title()
                    quickly_consumed.append(
                        {"display_name": display, "quantity": qty, "unit": unit}
                    )
        except Exception as e:
            logger.warning("Failed to compute quickly_consumed: %s", e)

    # Money saved estimate: use pricing service on consumed items (no ZIP path).
    consumed_tuples = [
        (
            (item.get("canonical_name") or "").strip(),
            float(item.get("quantity") or 0) or 0.0,
            (item.get("unit") or "ea").strip(),
        )
        for item in consumed
    ]
    prefetch_prices_for_items(consumed_tuples)
    money_saved_estimate = 0.0
    priced_count = 0
    total_priced = 0
    for item in consumed:
        try:
            canonical = (item.get("canonical_name") or "").strip()
            qty = float(item.get("quantity") or 0) or 0.0
            unit = (item.get("unit") or "ea").strip()
            if not canonical or qty <= 0:
                continue
            total_priced += 1
            price_info = get_estimated_price(name=canonical, qty=qty, unit=unit)
            value = price_info.get("price") if isinstance(price_info, dict) else None
            if isinstance(value, (int, float)) and value > 0:
                money_saved_estimate += float(value)
                priced_count += 1
        except Exception as e:
            logger.warning("Failed to estimate price for consumed item %s: %s", item.get("id"), e)
            continue
    money_saved_estimate = round(money_saved_estimate, 2)
    if total_priced == 0:
        logger.info("Pricing: 0 items priced (no consumable items).")
    elif priced_count == total_priced:
        logger.info("Pricing: %d items priced successfully.", priced_count)
    else:
        logger.info("Pricing: %d/%d items priced successfully.", priced_count, total_priced)

    return {
        "ok": True,
        "household_id": household_id,
        "period_days": 7,
        "by_status": {
            "consumed": {
                "count": consumed_count,
                "total_quantity": consumed_qty,
                "unit_summary": most_common_unit(consumed),
            },
            "discarded": {
                "count": discarded_count,
                "total_quantity": discarded_qty,
                "unit_summary": most_common_unit(discarded),
            },
        },
        "waste_ratio": round(waste_ratio, 4),
        "most_wasted_category": most_wasted,
        "top_consumed_items": top_consumed,
        "top_discarded_items": top_discarded,
        "quickly_consumed_items": quickly_consumed,
        "money_saved_estimate": money_saved_estimate,
    }


@app.get("/households/{household_id}/recipes/expiring")
def recipes_using_expiring_inventory(
    household_id: str,
    request: Request,
    window_days: int = 7,
    number: int = 10,
    ranking: int = 1,
    max_seed_ingredients: int = 8,
):
    """
    Return recipes that:
      1) use household items expiring within `window_days` (prioritized)
      2) have sufficient household quantities for ALL usedIngredients

    Returns [] if no expiring items or no satisfiable recipes.
    Requires Authorization header (Supabase JWT).
    """
    missing = require_spoonacular_key()
    if missing:
        return missing

    headers, error = get_user_headers(request)
    if error:
        return JSONResponse(status_code=401, content=error)

    inv = requests.get(
        f"{SUPABASE_URL}/rest/v1/inventory_items"
        f"?household_id=eq.{household_id}"
        f"&status=eq.active"
        f"&select=id,canonical_name,display_name,expiration_date,quantity,unit",
        headers=headers,
        timeout=8,
    )
    if inv.status_code != 200:
        return JSONResponse(
            status_code=502,
            content={
                "ok": False,
                "message": "Failed to fetch inventory",
                "status": inv.status_code,
            },
        )

    inventory_raw = inv.json()
    inventory_items = inventory_raw if isinstance(inventory_raw, list) else []

    # Use the existing Issue #37 logic
    expiring_items = list_expiring_items(inventory_items, threshold_days=window_days)
    if not expiring_items:
        return {
            "ok": True,
            "household_id": household_id,
            "window_days": window_days,
            "results": [],
        }

    expiring_items.sort(key=lambda it: it.get("days_left", 10**9))  # soonest first

    seed_names: list[str] = []
    for it in expiring_items:
        nm = (it.get("canonical_name") or it.get("display_name") or "").strip()
        if nm:
            seed_names.append(nm)
        if len(seed_names) >= max_seed_ingredients:
            break

    spoon = requests.get(
        "https://api.spoonacular.com/recipes/findByIngredients",
        params={
            "apiKey": SPOONACULAR_API_KEY,
            "ingredients": ",".join(seed_names),
            "number": number,
            "ranking": ranking,
            "ignorePantry": True,
        },
        timeout=10,
    )
    if spoon.status_code != 200:
        return JSONResponse(
            status_code=502,
            content={
                "ok": False,
                "message": "Failed to fetch recipes",
                "spoonacular_status": spoon.status_code,
            },
        )

    spoon_raw = spoon.json()
    candidates = spoon_raw if isinstance(spoon_raw, list) else []

    inv_totals = build_inventory_totals(inventory_items)
    all_keys = list(inv_totals.keys())

    expiring_keys = {
        ((it.get("canonical_name") or it.get("display_name") or "").strip().lower())
        for it in expiring_items
        if (it.get("canonical_name") or it.get("display_name"))
    }

    results = []
    for recipe in candidates:
        used = recipe.get("usedIngredients") or []
        used_names = [(u.get("name") or u.get("original") or "").strip().lower() for u in used]

        uses_expiring = []
        for uname in used_names:
            inv_key = find_inventory_key(uname, all_keys)
            if inv_key and inv_key in expiring_keys:
                uses_expiring.append(uname)

        # must use at least one expiring ingredient
        if not uses_expiring:
            continue

        ok_qty, _problems = recipe_has_sufficient_inventory(recipe, inv_totals)
        if not ok_qty:
            continue

        out = dict(recipe)
        out["kit_expiring"] = {
            "uses_expiring": uses_expiring,
            "seed_ingredients": seed_names,
            "window_days": window_days,
        }
        results.append(out)

    # prioritize recipes that use more expiring items
    results.sort(
        key=lambda x: len(x.get("kit_expiring", {}).get("uses_expiring", [])),
        reverse=True,
    )

    return {
        "ok": True,
        "household_id": household_id,
        "window_days": window_days,
        "seed_ingredients": seed_names,
        "results": results,
    }


@app.get("/recipes/search")
def search_recipes(query: str, number: int = 10):
    missing = require_spoonacular_key()
    if missing:
        return missing

    r = requests.get(
        "https://api.spoonacular.com/recipes/complexSearch",
        params={
            "apiKey": SPOONACULAR_API_KEY,
            "query": query,
            "number": number,
            "addRecipeInformation": True,
        },
        timeout=8,
    )
    if r.status_code != 200:
        return {
            "ok": False,
            "message": "Failed to fetch recipes",
            "spoonacular_status": r.status_code,
            "spoonacular_error": r.text,
        }
    return {"ok": True, "results": r.json().get("results", [])}


@app.get("/recipes/by-ingredients/scored")
def recipes_by_ingredients_scored(
    household_id: str,
    ingredients: str,
    number: int = 10,
    ranking: int = 1,
):
    """
    Same Spoonacular call as /recipes/by-ingredients, but enriched with KIT matching/scoring.
    We fetch household inventory to weight matches by expiration.
    """
    missing = require_spoonacular_key()
    if missing:
        return missing

    # pull household inventory
    inv = requests.get(
        f"{SUPABASE_URL}/rest/v1/inventory_items?household_id=eq.{household_id}&status=eq.active&select=id,canonical_name,display_name,expiration_date",
        headers={"apikey": SUPABASE_KEY, "Authorization": f"Bearer {SUPABASE_KEY}"},
        timeout=8,
    )
    if inv.status_code != 200:
        return {
            "ok": False,
            "message": "Failed to fetch inventory for scoring",
            "status": inv.status_code,
            "error": inv.text,
        }

    inventory_items = inv.json()

    # fetch recipes by ingredients from Spoonacular
    r = requests.get(
        "https://api.spoonacular.com/recipes/findByIngredients",
        params={
            "apiKey": SPOONACULAR_API_KEY,
            "ingredients": ingredients,
            "number": number,
            "ranking": ranking,
            "ignorePantry": True,
        },
        timeout=8,
    )
    if r.status_code != 200:
        return {
            "ok": False,
            "message": "Failed to fetch recipes by ingredients",
            "spoonacular_status": r.status_code,
            "spoonacular_error": r.text,
        }

    raw = r.json()
    scored = score_and_sort_findbyingredients(raw, inventory_items)

    return {"ok": True, "results": scored}


@app.get("/recipes/{recipe_id}/information")
def get_recipe_info(recipe_id: int):
    missing = require_spoonacular_key()
    if missing:
        return missing

    r = requests.get(
        f"https://api.spoonacular.com/recipes/{recipe_id}/information",
        params={"apiKey": SPOONACULAR_API_KEY},
        timeout=8,
    )

    if r.status_code != 200:
        return {
            "ok": False,
            "message": "Failed to fetch recipe info",
            "status": r.status_code,
        }

    return {"ok": True, "recipe": r.json()}


class NewItemBody(BaseModel):
    household_id: str = Field(..., min_length=1)
    name: str = Field(..., min_length=1)
    category_id: Optional[str] = None
    category: Optional[str] = None
    quantity: float = Field(..., gt=0)
    unit: str = Field(..., min_length=1)
    purchase_date: Optional[date] = None
    expiration_date: Optional[date] = None


@app.post("/items")
def create_item(payload: NewItemBody, request: Request):
    headers, error = get_user_headers(request)
    if error:
        return error

    user_id = get_user_id(request)
    role = get_user_role_in_household(user_id, payload.household_id) if user_id else None
    if role not in ("owner", "member"):
        return JSONResponse(
            status_code=403, content={"ok": False, "message": "Viewers cannot add or edit items."}
        )

    purchase_date = payload.purchase_date or date.today()

    # if expiration is missing, infer a default based on item name
    expiration = payload.expiration_date
    if expiration is None:
        inferred_days = infer_default_expiration_days(payload.name.strip().lower())
        if inferred_days is not None:
            expiration = purchase_date + timedelta(days=inferred_days)

    resolved_category_id, resolved_category_name, category_error = resolve_item_category(
        payload.household_id, payload.category_id, payload.category
    )
    if category_error:
        return category_error

    insert_body = {
        "household_id": payload.household_id,
        "canonical_name": payload.name.strip().lower(),
        "display_name": payload.name.strip(),
        "category_id": resolved_category_id,
        "category": resolved_category_name,
        "quantity": payload.quantity,
        "unit": payload.unit,
        "purchase_date": purchase_date.isoformat(),
        "expiration_date": expiration.isoformat() if expiration else None,
        "status": "active",
    }

    r = requests.post(
        f"{SUPABASE_URL}/rest/v1/inventory_items",
        headers={
            **headers,
            "Content-Type": "application/json",
            "Prefer": "return=representation",
        },
        json=insert_body,
        timeout=8,
    )
    if r.status_code not in (200, 201):
        return {
            "ok": False,
            "message": "Failed to create item",
            "supabase_status": r.status_code,
            "supabase_error": r.text,
        }

    created_item = r.json()[0]
    created_item["category_id"] = resolved_category_id
    created_item["category"] = resolved_category_name
    display_name = (created_item.get("display_name") or payload.name).strip()
    return {
        "ok": True,
        "message": f'Item "{display_name}" created successfully.',
        "item": created_item,
    }


@app.delete("/items/{item_id}")
def delete_item(item_id: str, request: Request):
    headers, error = get_user_headers(request)
    if error:
        return error

    # Resolve item's household and enforce role
    check = requests.get(
        f"{SUPABASE_URL}/rest/v1/inventory_items?id=eq.{item_id}&select=id,household_id,display_name",
        headers={"apikey": SUPABASE_KEY, "Authorization": f"Bearer {SUPABASE_KEY}"},
        timeout=5,
    )
    if check.status_code != 200:
        return {
            "ok": False,
            "message": "Failed to check if item exists",
            "supabase_status": check.status_code,
            "supabase_error": check.text,
        }
    if len(check.json()) == 0:
        return JSONResponse(
            status_code=404,
            content={"ok": False, "message": "Item was not found"},
        )

    item_row = check.json()[0]
    item_household_id = item_row.get("household_id")
    user_id = get_user_id(request)
    role = (
        get_user_role_in_household(user_id, item_household_id)
        if user_id and item_household_id
        else None
    )
    if role not in ("owner", "member"):
        return JSONResponse(
            status_code=403, content={"ok": False, "message": "Viewers cannot delete items."}
        )

    r = requests.delete(
        f"{SUPABASE_URL}/rest/v1/inventory_items?id=eq.{item_id}",
        headers={
            **headers,
            "Prefer": "return=minimal",
        },
        timeout=5,
    )
    if r.status_code not in (200, 204):
        return {
            "ok": False,
            "message": "Failed to delete item",
            "supabase_status": r.status_code,
            "supabase_error": r.text,
        }

    display_name = (item_row.get("display_name") or "").strip()
    if display_name:
        msg = f'Item "{display_name}" has been deleted.'
    else:
        msg = "Item has been deleted."
    return {
        "ok": True,
        "message": msg,
        "deleted_id": item_id,
    }


class UpdateItemBody(BaseModel):
    display_name: Optional[str] = None
    category_id: Optional[str] = None
    category: Optional[str] = None
    quantity: Optional[float] = None
    unit: Optional[str] = None
    purchase_date: Optional[date] = None
    expiration_date: Optional[date] = None
    status: Optional[str] = None


@app.put("/items/{item_id}")
def update_item(item_id: str, payload: UpdateItemBody, request: Request):
    headers, error = get_user_headers(request)
    if error:
        return error

    # Resolve item's household and enforce role
    check = requests.get(
        f"{SUPABASE_URL}/rest/v1/inventory_items?id=eq.{item_id}&select=id,household_id",
        headers={"apikey": SUPABASE_KEY, "Authorization": f"Bearer {SUPABASE_KEY}"},
        timeout=5,
    )
    if check.status_code != 200 or not check.json():
        return JSONResponse(
            status_code=404,
            content={"ok": False, "message": "Item was not found"},
        )

    item_household_id = check.json()[0].get("household_id")
    user_id = get_user_id(request)
    role = (
        get_user_role_in_household(user_id, item_household_id)
        if user_id and item_household_id
        else None
    )
    if role not in ("owner", "member"):
        return JSONResponse(
            status_code=403,
            content={"ok": False, "message": "Viewers cannot edit items."},
        )

    # exclude unset fields
    update_data = payload.model_dump(exclude_unset=True)

    if "category_id" in update_data or "category" in update_data:
        resolved_category_id, resolved_category_name, category_error = resolve_item_category(
            item_household_id,
            update_data.get("category_id"),
            update_data.get("category"),
        )
        if category_error:
            return category_error
        update_data["category_id"] = resolved_category_id
        update_data["category"] = resolved_category_name

    # ensure date fields are JSON-serializable (ISO strings)
    for key in ("purchase_date", "expiration_date"):
        val = update_data.get(key)
        if isinstance(val, date):
            update_data[key] = val.isoformat()

    r = requests.patch(
        f"{SUPABASE_URL}/rest/v1/inventory_items?id=eq.{item_id}",
        headers={
            **headers,
            "Content-Type": "application/json",
            "Prefer": "return=representation",
        },
        json=update_data,
        timeout=5,
    )
    if r.status_code != 200:
        return {
            "ok": False,
            "message": "Failed to update item",
            "supabase_status": r.status_code,
            "supabase_error": r.text,
        }

    updated_row = r.json()[0]
    categories, _ = fetch_household_categories(item_household_id)
    if categories is not None:
        decorated = decorate_items_with_category_labels([updated_row], categories)
        updated_row = decorated[0]
    elif is_uncategorized_name(updated_row.get("category")):
        updated_row["category"] = UNCATEGORIZED_LABEL
        updated_row["category_id"] = updated_row.get("category_id") or None

    display_name = (updated_row.get("display_name") or "").strip()
    if display_name:
        msg = f'Item "{display_name}" has been updated.'
    else:
        msg = "Item has been updated."

    return {
        "ok": True,
        "message": msg,
        "item": updated_row,
    }


@app.get("/pricing/estimate")
def pricing_estimate(name: str, qty: float, unit: str = "ea"):
    """
    No-ZIP pricing: estimate USD value for an item (name, qty, unit).
    Returns only { price: number, currency: "USD" }. For testing and future trigger integration.
    """
    try:
        return get_estimated_price(name=name, qty=qty, unit=unit)
    except Exception as e:
        logger.warning("Pricing estimate failed: %s", e)
        return {"price": 0.0, "currency": "USD"}


@app.post("/notifications/check")
def trigger_notification_check(request: Request):
    """
    Manually trigger a notification check (useful for testing).
    Requires authentication.
    """
    headers, error = get_user_headers(request)
    if error:
        return error

    try:
        result = check_and_notify_expiring_items()
        return {
            "ok": True,
            "message": "Notification check completed",
            "results": result,
        }
    except Exception as e:
        logger.error(f"Error during notification check: {e}")
        return {
            "ok": False,
            "message": f"Error during notification check: {str(e)}",
        }


@app.get("/notifications/status")
def get_notification_status():
    """
    Get the status of the notification scheduler.
    """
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


## Open food facts api endpoint

OFF_URL = "https://world.openfoodfacts.org/api/v2/product/"


@app.get("/product/{barcode}")
def get_product(barcode: str):
    response = requests.get(
        f"{OFF_URL}{barcode}.json",
        headers={"User-Agent": "KIT/1.0 (timothytwu@ucsb.edu)"},
    )

    if response.status_code != 200:
        return {"error": "Failed to fetch product"}

    data = response.json()

    if data.get("status") == 0:
        return {"error": "Product not found"}

    product = data["product"]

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
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
