from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv
from pathlib import Path
import os
import requests
import uvicorn
from pydantic import BaseModel, Field
from typing import Optional
from datetime import date
from services.inventory_match import score_and_sort_findbyingredients

BASE_DIR = Path(__file__).resolve().parents[1]
ENV_PATH = BASE_DIR / ".env"
load_dotenv(ENV_PATH)

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY")
SPOONACULAR_API_KEY = os.getenv("SPOONACULAR_API_KEY")

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:8081"],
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

@app.get("/")
def read_root():
    return {
        "message": "Welcome to the KIT Backend API",
        "docs": "/docs",
        "status": "online"
    }

@app.get("/health/db")
def db_health():
    r = requests.get(
        f"{SUPABASE_URL}/rest/v1/households?select=id",
        headers={
            "apikey": SUPABASE_KEY,
            "Authorization": f"Bearer {SUPABASE_KEY}"
        },
        timeout=5
    )
    return {
        "ok": r.status_code == 200,
        "status": r.status_code,
        "rows": len(r.json()) if r.status_code == 200 else None
    }

@app.get("/households/{household_id}/inventory")
def get_household_inventory(household_id: str):
    r = requests.get(
        f"{SUPABASE_URL}/rest/v1/inventory_items?household_id=eq.{household_id}&status=eq.active",
        headers={
            "apikey": SUPABASE_KEY,
            "Authorization": f"Bearer {SUPABASE_KEY}"
        },
        timeout=5
    )

    if r.status_code != 200:
        return {"ok": False, "error": "Failed to fetch inventory", "status": r.status_code}
    
    return {
        "ok": True,
        "household_id": household_id,
        "items": r.json()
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
def create_item(payload: NewItemBody):
    purchase_date = payload.purchase_date or date.today()

    insert_body = {
        "household_id": payload.household_id,
        "canonical_name": payload.name.strip().lower(),
        "display_name": payload.name.strip(),
        "quantity": payload.quantity,
        "unit": payload.unit,
        "purchase_date": purchase_date.isoformat(),
        "expiration_date": payload.expiration_date.isoformat() if payload.expiration_date else None,
        "status": "active",
    }
    r = requests.post(
        f"{SUPABASE_URL}/rest/v1/inventory_items",
        headers={
            "apikey": SUPABASE_KEY,
            "Authorization": f"Bearer {SUPABASE_KEY}",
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

    return {
        "ok": True, 
        "item": 
        r.json()[0]
    }

@app.delete("/items/{item_id}")
def delete_item(item_id: str):
    check = requests.get(
        f"{SUPABASE_URL}/rest/v1/inventory_items?id=eq.{item_id}&select=id",
        headers={
            "apikey": SUPABASE_KEY,
            "Authorization": f"Bearer {SUPABASE_KEY}",
        },
        timeout=5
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
            "apikey": SUPABASE_KEY,
            "Authorization": f"Bearer {SUPABASE_KEY}",
            "Prefer": "return=minimal",
        },
        timeout=5
    )
    if r.status_code not in (200, 204):
        return {
            "ok": False,
            "message": "Failed to delete item",
            "supabase_status": r.status_code,
            "supabase_error": r.text,
        }
    return {
        "ok": True,
        "message": f"Item with id {item_id} has been deleted.",
        "deleted_id": item_id,
    }
@app.put("/items/{item_id}")
def update_item(item_id: str, item: dict):
    r = requests.patch(
        f"{SUPABASE_URL}/rest/v1/inventory_items?id=eq.{item_id}",
        headers={
            "apikey": SUPABASE_KEY,
            "Authorization": f"Bearer {SUPABASE_KEY}",
            "Content-Type": "application/json",
            "Prefer": "return=representation",
        }, 
        json = item,
        timeout=5,
    )
    if r.status_code != 200:
        return {
            "ok": False,
            "message": "Failed to update item",
            "supabase_status": r.status_code,
            "supabase_error": r.text,
        }
    else:
        return {
            "ok": True,
            "message": f"Item with id {item_id} has been updated.",
            "item": r.json()[0],
        }

if __name__ == "__main__":
    uvicorn.run("main:app", host="127.0.0.1", port=8000, reload=True)
