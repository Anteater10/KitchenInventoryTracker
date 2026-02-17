# backend/app/main.py
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv
from pathlib import Path
import os
import requests
import uvicorn
from pydantic import BaseModel, Field
from typing import Optional
from datetime import date, timedelta
from contextlib import asynccontextmanager
from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.cron import CronTrigger
import logging
from app.services.inventory_match import score_and_sort_findbyingredients
from app.services.notifications import check_and_notify_expiring_items

BASE_DIR = Path(__file__).resolve().parents[1]
ENV_PATH = BASE_DIR / ".env"
load_dotenv(ENV_PATH)

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY")
SUPABASE_ANON_KEY = os.getenv("SUPABASE_ANON_KEY")
SPOONACULAR_API_KEY = os.getenv("SPOONACULAR_API_KEY")

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s"
)
logger = logging.getLogger(__name__)

# Initialize scheduler
scheduler = BackgroundScheduler()


@asynccontextmanager
async def lifespan(app: FastAPI):
    """
    Lifespan context manager for FastAPI startup/shutdown.
    Starts the notification scheduler on app startup.
    """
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
        return None, {"ok": False, "message": "Missing SUPABASE_ANON_KEY in backend/.env"}
    return {
        "apikey": SUPABASE_ANON_KEY,
        "Authorization": auth_header,
    }, None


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
    check = requests.get(
        f"{SUPABASE_URL}/rest/v1/inventory_items?id=eq.{item_id}&select=id",
        headers=headers,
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
        return {"ok": False, "message": f"Item with id {item_id} was not found"}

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


if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
