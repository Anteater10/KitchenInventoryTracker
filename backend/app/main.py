from fastapi import FastAPI
from dotenv import load_dotenv
import os
import requests
import uvicorn

load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY")

app = FastAPI()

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

if __name__ == "__main__":
    uvicorn.run("main:app", host="127.0.0.1", port=8000, reload=True)
