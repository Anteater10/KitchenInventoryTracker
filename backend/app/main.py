# backend/app/main.py
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv
from pathlib import Path
import os
import random
import requests
import uvicorn
from pydantic import BaseModel, Field
from typing import Optional
from datetime import date, timedelta
from services.inventory_match import score_and_sort_findbyingredients

BASE_DIR = Path(__file__).resolve().parents[1]
ENV_PATH = BASE_DIR / ".env"
load_dotenv(ENV_PATH)

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY")
SUPABASE_ANON_KEY = os.getenv("SUPABASE_ANON_KEY")
SPOONACULAR_API_KEY = os.getenv("SPOONACULAR_API_KEY")

app = FastAPI()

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
        return None, {"ok": False, "message": "Missing SUPABASE_ANON_KEY in backend/.env"}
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
    return {"ok": True, "household": household}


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
            content={"ok": False, "message": "Backend missing SUPABASE_SERVICE_ROLE_KEY"},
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
        return {"ok": False, "message": "Failed to look up household", "status": r.status_code}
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
        return {"ok": True, "household": household}
    if member_r.status_code == 409:
        return JSONResponse(
            status_code=409,
            content={"ok": False, "message": "You are already a member of this household"},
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
            content={"ok": False, "message": "Backend missing SUPABASE_SERVICE_ROLE_KEY"},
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
        return JSONResponse(status_code=404, content={"ok": False, "message": "Household not found"})
    household = h_r.json()[0]
    if household.get("invite_code"):
        return {"ok": True, "household": household}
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
    return {"ok": True, "household": out, "invite_code": invite_code}


@app.delete("/households/{household_id}")
def delete_household(household_id: str, request: Request):
    """Delete a household. Only the owner may do this."""
    user_id = get_user_id(request)
    if not user_id:
        return JSONResponse(status_code=401, content={"ok": False, "message": "Missing or invalid authorization"})
    if not SUPABASE_KEY:
        return JSONResponse(status_code=500, content={"ok": False, "message": "Backend missing SUPABASE_SERVICE_ROLE_KEY"})

    role = get_user_role_in_household(user_id, household_id)
    if role != "owner":
        return JSONResponse(status_code=403, content={"ok": False, "message": "Only the owner can delete this household."})

    h_r = requests.get(
        f"{SUPABASE_URL}/rest/v1/households?id=eq.{household_id}&select=id",
        headers={"apikey": SUPABASE_KEY, "Authorization": f"Bearer {SUPABASE_KEY}"},
        timeout=5,
    )
    if h_r.status_code != 200 or not h_r.json():
        return JSONResponse(status_code=404, content={"ok": False, "message": "Household not found."})

    # Delete memberships first, then the household row
    requests.delete(
        f"{SUPABASE_URL}/rest/v1/household_memberships?household_id=eq.{household_id}",
        headers={"apikey": SUPABASE_KEY, "Authorization": f"Bearer {SUPABASE_KEY}", "Prefer": "return=minimal"},
        timeout=8,
    )
    del_r = requests.delete(
        f"{SUPABASE_URL}/rest/v1/households?id=eq.{household_id}",
        headers={"apikey": SUPABASE_KEY, "Authorization": f"Bearer {SUPABASE_KEY}", "Prefer": "return=minimal"},
        timeout=8,
    )
    if del_r.status_code not in (200, 204):
        return JSONResponse(status_code=500, content={"ok": False, "message": "Failed to delete household."})
    return {"ok": True}


@app.post("/households/{household_id}/leave")
def leave_household(household_id: str, request: Request):
    """Leave a household. Owners must transfer ownership first."""
    user_id = get_user_id(request)
    if not user_id:
        return JSONResponse(status_code=401, content={"ok": False, "message": "Missing or invalid authorization"})
    if not SUPABASE_KEY:
        return JSONResponse(status_code=500, content={"ok": False, "message": "Backend missing SUPABASE_SERVICE_ROLE_KEY"})

    role = get_user_role_in_household(user_id, household_id)
    if role is None:
        return JSONResponse(status_code=404, content={"ok": False, "message": "You are not a member of this household."})
    if role == "owner":
        return JSONResponse(status_code=403, content={"ok": False, "message": "Transfer ownership to another member first."})

    del_r = requests.delete(
        f"{SUPABASE_URL}/rest/v1/household_memberships?household_id=eq.{household_id}&user_id=eq.{user_id}",
        headers={"apikey": SUPABASE_KEY, "Authorization": f"Bearer {SUPABASE_KEY}", "Prefer": "return=minimal"},
        timeout=8,
    )
    if del_r.status_code not in (200, 204):
        return JSONResponse(status_code=500, content={"ok": False, "message": "Failed to leave household."})
    return {"ok": True}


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
        return {"ok": False, "error": "Failed to fetch inventory", "status": r.status_code}

    return {"ok": True, "household_id": household_id, "items": r.json()}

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
        return {"ok": False, "message": "Failed to fetch inventory for scoring", "status": inv.status_code, "error": inv.text}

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


class NewItemBody(BaseModel):
    household_id: str = Field(..., min_length=1)
    name: str = Field(..., min_length=1)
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
        return JSONResponse(status_code=403, content={"ok": False, "message": "Viewers cannot add or edit items."})

    purchase_date = payload.purchase_date or date.today()

    # if expiration is missing, infer a default based on item name
    expiration = payload.expiration_date
    if expiration is None:
        inferred_days = infer_default_expiration_days(payload.name.strip().lower())
        if inferred_days is not None:
            expiration = purchase_date + timedelta(days=inferred_days)

    insert_body = {
        "household_id": payload.household_id,
        "canonical_name": payload.name.strip().lower(),
        "display_name": payload.name.strip(),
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

    return {"ok": True, "item": r.json()[0]}


@app.delete("/items/{item_id}")
def delete_item(item_id: str, request: Request):
    headers, error = get_user_headers(request)
    if error:
        return error

    # Resolve item's household and enforce role
    check = requests.get(
        f"{SUPABASE_URL}/rest/v1/inventory_items?id=eq.{item_id}&select=id,household_id",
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
        return JSONResponse(status_code=404, content={"ok": False, "message": f"Item with id {item_id} was not found"})

    item_household_id = check.json()[0].get("household_id")
    user_id = get_user_id(request)
    role = get_user_role_in_household(user_id, item_household_id) if user_id and item_household_id else None
    if role not in ("owner", "member"):
        return JSONResponse(status_code=403, content={"ok": False, "message": "Viewers cannot delete items."})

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
    return {"ok": True, "message": f"Item with id {item_id} has been deleted.", "deleted_id": item_id}


@app.put("/items/{item_id}")
def update_item(item_id: str, item: dict, request: Request):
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
        return JSONResponse(status_code=404, content={"ok": False, "message": f"Item with id {item_id} was not found"})

    item_household_id = check.json()[0].get("household_id")
    user_id = get_user_id(request)
    role = get_user_role_in_household(user_id, item_household_id) if user_id and item_household_id else None
    if role not in ("owner", "member"):
        return JSONResponse(status_code=403, content={"ok": False, "message": "Viewers cannot edit items."})

    r = requests.patch(
        f"{SUPABASE_URL}/rest/v1/inventory_items?id=eq.{item_id}",
        headers={
            **headers,
            "Content-Type": "application/json",
            "Prefer": "return=representation",
        },
        json=item,
        timeout=5,
    )
    if r.status_code != 200:
        return {
            "ok": False,
            "message": "Failed to update item",
            "supabase_status": r.status_code,
            "supabase_error": r.text,
        }

    return {"ok": True, "message": f"Item with id {item_id} has been updated.", "item": r.json()[0]}


if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
