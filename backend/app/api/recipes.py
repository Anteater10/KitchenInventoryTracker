# backend/app/api/recipes.py - recipe search and info

import requests
from fastapi import APIRouter
from fastapi.responses import JSONResponse

router = APIRouter()


def _main():
    import app.main as m

    return m


@router.get("/search")
def search_recipes(query: str, number: int = 10):
    m = _main()
    missing = m.require_spoonacular_key()
    if missing:
        return missing
    r = requests.get(
        "https://api.spoonacular.com/recipes/complexSearch",
        params={
            "apiKey": m.SPOONACULAR_API_KEY,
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


@router.get("/by-ingredients/scored")
def recipes_by_ingredients_scored(
    household_id: str,
    ingredients: str,
    number: int = 10,
    ranking: int = 1,
):
    """Recipes by ingredients with KIT expiration-aware scoring."""
    m = _main()
    missing = m.require_spoonacular_key()
    if missing:
        return missing
    inv = requests.get(
        f"{m.SUPABASE_URL}/rest/v1/inventory_items?household_id=eq.{household_id}&status=eq.active&select=id,canonical_name,display_name,expiration_date",
        headers={"apikey": m.SUPABASE_KEY, "Authorization": f"Bearer {m.SUPABASE_KEY}"},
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
    r = requests.get(
        "https://api.spoonacular.com/recipes/findByIngredients",
        params={
            "apiKey": m.SPOONACULAR_API_KEY,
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
    from app.services.inventory_match import score_and_sort_findbyingredients

    raw = r.json()
    scored = score_and_sort_findbyingredients(raw, inventory_items)
    return {"ok": True, "results": scored}


@router.get("/{recipe_id}/information")
def get_recipe_info(recipe_id: int):
    m = _main()
    missing = m.require_spoonacular_key()
    if missing:
        return missing
    r = requests.get(
        f"https://api.spoonacular.com/recipes/{recipe_id}/information",
        params={"apiKey": m.SPOONACULAR_API_KEY},
        timeout=8,
    )
    if r.status_code != 200:
        return {"ok": False, "message": "Failed to fetch recipe info", "status": r.status_code}
    return {"ok": True, "recipe": r.json()}
