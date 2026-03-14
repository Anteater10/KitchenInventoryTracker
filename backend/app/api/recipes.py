# backend/app/api/recipes.py - recipe search and info

import math
import time
import requests
from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from app.services.environmental import (
    compute_recipe_environmental_impact_from_extended_ingredients,
)
from app.services.inventory_match import (
    build_inventory_totals,
    find_inventory_key,
    normalize_ingredient_name,
)
from app.utils.expiration import days_left
from app.utils.units import normalize_unit, to_base

router = APIRouter()
RECIPE_INFO_TTL_SECONDS = 15 * 60
_recipe_info_cache: dict[int, dict] = {}

SEARCH_CACHE_TTL_SECONDS = 30 * 60
BY_INGREDIENTS_CACHE_TTL_SECONDS = 15 * 60
_search_cache: dict[str, dict] = {}
_by_ingredients_cache: dict[str, dict] = {}

# Quota tracking — resets daily
_api_call_count: int = 0
_api_call_day: str = ""
SPOONACULAR_DAILY_LIMIT = 140


def _check_and_increment_quota() -> dict | None:
    """Increment the daily API call counter.  Return an error dict if over limit, else None."""
    global _api_call_count, _api_call_day
    from datetime import date

    today = date.today().isoformat()
    if _api_call_day != today:
        _api_call_count = 0
        _api_call_day = today
    if _api_call_count >= SPOONACULAR_DAILY_LIMIT:
        return {
            "ok": False,
            "message": "Spoonacular daily API quota exceeded. Try again tomorrow.",
            "calls_today": _api_call_count,
            "daily_limit": SPOONACULAR_DAILY_LIMIT,
        }
    _api_call_count += 1
    return None


def _main():
    import app.main as m

    return m


class ConsumeRecipeBody(BaseModel):
    household_id: str = Field(..., min_length=1)
    servings: float = Field(..., gt=0)
    matched_ingredients: list[dict] | None = None
    item_deductions: list[dict] | None = None


@router.get("/quota")
def get_recipe_quota():
    from datetime import date

    today = date.today().isoformat()
    used = _api_call_count if _api_call_day == today else 0
    return {
        "ok": True,
        "calls_today": used,
        "daily_limit": 150,
        "warning_threshold": SPOONACULAR_DAILY_LIMIT,
    }


def _fetch_recipe_information(recipe_id: int) -> tuple[dict | None, int | None]:
    """Get Spoonacular recipe information with in-memory TTL caching."""
    now = time.time()
    cached = _recipe_info_cache.get(recipe_id)
    if cached and float(cached.get("expires_at") or 0) > now:
        return cached.get("recipe"), None

    quota_err = _check_and_increment_quota()
    if quota_err:
        return None, None

    m = _main()
    r = requests.get(
        f"https://api.spoonacular.com/recipes/{recipe_id}/information",
        params={"apiKey": m.SPOONACULAR_API_KEY},
        timeout=10,
    )
    if r.status_code != 200:
        return None, r.status_code

    recipe_data = r.json()
    recipe = recipe_data if isinstance(recipe_data, dict) else {}
    _recipe_info_cache[recipe_id] = {"recipe": recipe, "expires_at": now + RECIPE_INFO_TTL_SECONDS}
    return recipe, None


def _normalize_lower_is_better_to_score(values: list[float | None]) -> list[float]:
    known_values = [float(value) for value in values if value is not None]
    if not known_values:
        return [0.0 for _ in values]

    minimum = min(known_values)
    maximum = max(known_values)

    if math.isclose(minimum, maximum, rel_tol=1e-9, abs_tol=1e-9):
        return [100.0 if value is not None else 0.0 for value in values]

    span = maximum - minimum
    return [
        ((maximum - float(value)) / span) * 100.0 if value is not None else 0.0 for value in values
    ]


def _attach_environmental_scores_for_eco_sort(scored_recipes: list[dict]) -> list[dict]:
    recipes_out = [dict(recipe) for recipe in scored_recipes]
    raw_carbon_values: list[float | None] = []
    raw_water_values: list[float | None] = []

    for recipe in recipes_out:
        recipe_id = recipe.get("id")
        detail_recipe: dict | None = None

        try:
            recipe_id_int = int(recipe_id)
        except (TypeError, ValueError):
            recipe_id_int = None

        if recipe_id_int is not None:
            fetched, _ = _fetch_recipe_information(recipe_id_int)
            if isinstance(fetched, dict):
                detail_recipe = fetched

        extended_ingredients = []
        if detail_recipe is not None:
            maybe_ingredients = detail_recipe.get("extendedIngredients") or []
            if isinstance(maybe_ingredients, list):
                extended_ingredients = maybe_ingredients

        # Keep eco list sorting fast and deterministic on the recipes screen.
        environmental = compute_recipe_environmental_impact_from_extended_ingredients(
            extended_ingredients,
            allow_llm_fallback=False,
        )
        recipe["environmental"] = environmental

        confidence = float(environmental.get("confidence") or 0.0)
        total_ingredients = int(environmental.get("total_ingredients") or 0)
        if confidence > 0 and total_ingredients > 0:
            raw_carbon_values.append(float(environmental.get("carbon_total") or 0.0))
            raw_water_values.append(float(environmental.get("water_total") or 0.0))
        else:
            raw_carbon_values.append(None)
            raw_water_values.append(None)

    carbon_scores = _normalize_lower_is_better_to_score(raw_carbon_values)
    water_scores = _normalize_lower_is_better_to_score(raw_water_values)

    for i, recipe in enumerate(recipes_out):
        environmental = dict(recipe.get("environmental") or {})
        carbon_score = carbon_scores[i]
        water_score = water_scores[i]
        eco_score = 0.5 * carbon_score + 0.5 * water_score
        kit_score = float((recipe.get("kit_match") or {}).get("score") or 0.0)
        confidence = float(environmental.get("confidence") or 0.0)
        coverage_factor = 0.5 + 0.5 * confidence
        final_eco_sort_score = (0.55 * eco_score + 0.45 * kit_score) * coverage_factor

        environmental["carbon_score"] = carbon_score
        environmental["water_score"] = water_score
        environmental["eco_score"] = eco_score
        environmental["coverage_factor"] = coverage_factor
        environmental["final_eco_sort_score"] = final_eco_sort_score
        recipe["environmental"] = environmental

    recipes_out.sort(
        key=lambda recipe: float(
            (recipe.get("environmental") or {}).get("final_eco_sort_score") or 0.0
        ),
        reverse=True,
    )
    return recipes_out


@router.get("/search")
def search_recipes(query: str, number: int = 10):
    m = _main()
    missing = m.require_spoonacular_key()
    if missing:
        return missing

    cache_key = f"{query.lower()}:{number}"
    now = time.time()
    cached = _search_cache.get(cache_key)
    if cached and float(cached.get("expires_at") or 0) > now:
        return {"ok": True, "results": cached["results"], "cached": True}

    quota_err = _check_and_increment_quota()
    if quota_err:
        return quota_err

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
    results = r.json().get("results", [])
    _search_cache[cache_key] = {"results": results, "expires_at": now + SEARCH_CACHE_TTL_SECONDS}
    return {"ok": True, "results": results}


@router.get("/by-ingredients/scored")
def recipes_by_ingredients_scored(
    household_id: str,
    ingredients: str,
    number: int = 10,
    ranking: int = 1,
    sort_mode: str | None = None,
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

    normalized_sort_mode = (sort_mode or "").strip().lower() or "default"
    cache_key = f"{household_id}:{ingredients.lower()}:{number}:{ranking}:{normalized_sort_mode}"
    now = time.time()
    cached = _by_ingredients_cache.get(cache_key)
    if cached and float(cached.get("expires_at") or 0) > now:
        return {"ok": True, "results": cached["results"], "cached": True}

    quota_err = _check_and_increment_quota()
    if quota_err:
        return quota_err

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
    if normalized_sort_mode == "eco":
        scored = _attach_environmental_scores_for_eco_sort(scored)
    _by_ingredients_cache[cache_key] = {
        "results": scored,
        "expires_at": now + BY_INGREDIENTS_CACHE_TTL_SECONDS,
    }
    return {"ok": True, "results": scored}


@router.get("/{recipe_id}/information")
def get_recipe_info(recipe_id: int):
    m = _main()
    missing = m.require_spoonacular_key()
    if missing:
        return missing
    recipe, error_status = _fetch_recipe_information(recipe_id)
    if recipe is None:
        return {"ok": False, "message": "Failed to fetch recipe info", "status": error_status}
    recipe_out = dict(recipe)
    extended_ingredients = recipe.get("extendedIngredients") or []
    if not isinstance(extended_ingredients, list):
        extended_ingredients = []
    recipe_out["environmental"] = compute_recipe_environmental_impact_from_extended_ingredients(
        extended_ingredients
    )
    return {"ok": True, "recipe": recipe_out}


@router.post("/{recipe_id}/consume")
def consume_recipe(recipe_id: int, payload: ConsumeRecipeBody, request: Request):
    """
    Deduct recipe ingredients from active inventory, scaled by target servings.
    Fully deducted batches are marked consumed; partially deducted batches are split
    into one consumed row and one remaining active row.
    """
    m = _main()
    headers, error = m.get_user_headers(request)
    if error:
        return JSONResponse(status_code=401, content=error)

    user_id = m.get_user_id(request)
    role = m.get_user_role_in_household(user_id, payload.household_id) if user_id else None
    if role not in ("owner", "member"):
        return JSONResponse(
            status_code=403,
            content={"ok": False, "message": "Viewers cannot consume inventory items."},
        )

    missing = m.require_spoonacular_key()
    if missing:
        return missing

    recipe, recipe_status = _fetch_recipe_information(recipe_id)
    if recipe is None:
        return JSONResponse(
            status_code=502,
            content={
                "ok": False,
                "message": "Failed to fetch recipe info",
                "status": recipe_status,
            },
        )

    inv_r = requests.get(
        f"{m.SUPABASE_URL}/rest/v1/inventory_items"
        f"?household_id=eq.{payload.household_id}"
        f"&status=eq.active"
        f"&select=id,household_id,canonical_name,display_name,category,category_id,quantity,unit,purchase_date,expiration_date,created_by",
        headers=headers,
        timeout=8,
    )
    if inv_r.status_code != 200:
        return JSONResponse(
            status_code=502,
            content={
                "ok": False,
                "message": "Failed to fetch inventory",
                "status": inv_r.status_code,
            },
        )
    inventory_data = inv_r.json()
    inventory_items = inventory_data if isinstance(inventory_data, list) else []
    inv_totals = build_inventory_totals(inventory_items)
    inv_keys = list(inv_totals.keys())

    recipe_servings = float(recipe.get("servings") or 1.0)
    if recipe_servings <= 0:
        recipe_servings = 1.0
    scale = float(payload.servings) / recipe_servings

    # When item_deductions are provided we skip ingredients entirely.
    _item_deductions_provided = (
        isinstance(payload.item_deductions, list) and len(payload.item_deductions) > 0
    )
    matched_ingredients = payload.matched_ingredients or []
    use_matched_ingredients = isinstance(matched_ingredients, list) and len(matched_ingredients) > 0
    if _item_deductions_provided:
        ingredient_source = "item_deductions"
    elif use_matched_ingredients:
        ingredient_source = "matched_ingredients"
    else:
        ingredient_source = "extended_ingredients"
    ingredients = (
        matched_ingredients
        if use_matched_ingredients
        else (recipe.get("extendedIngredients") or [])
    )
    # Only check for empty ingredients when NOT using item_deductions path
    if not _item_deductions_provided and (
        not isinstance(ingredients, list) or len(ingredients) == 0
    ):
        return {
            "ok": True,
            "message": "No ingredients found to consume for this recipe.",
            "recipe_id": recipe_id,
            "servings": payload.servings,
            "ingredient_source": ingredient_source,
            "inventory_updates": [],
            "ingredients_applied": [],
            "ingredients_skipped": [],
        }

    # Build per-batch availability in base units for deterministic allocation.
    batch_state: dict[str, dict] = {}
    batches_by_key: dict[str, list[str]] = {}
    for row in inventory_items:
        row_id = str(row.get("id") or "")
        key = normalize_ingredient_name(row.get("canonical_name") or row.get("display_name"))
        if not row_id or not key:
            continue
        qty = float(row.get("quantity") or 0.0)
        unit = normalize_unit(row.get("unit") or "ea")
        conv = to_base(qty, unit)
        if conv is None:
            continue
        kind, base_qty = conv
        batch_state[row_id] = {
            "id": row_id,
            "key": key,
            "kind": kind,
            "unit": unit,
            "unit_to_base": (to_base(1.0, unit) or (kind, 1.0))[1],
            "original_qty": qty,
            "original_base_qty": base_qty,
            "remaining_base_qty": base_qty,
            "row": row,
        }
        batches_by_key.setdefault(key, []).append(row_id)

    # Prefer consuming earliest-expiring batches first.
    for key in batches_by_key:
        batches_by_key[key].sort(
            key=lambda batch_id: (
                expiration_days
                if (
                    expiration_days := days_left(
                        batch_state[batch_id]["row"].get("expiration_date")
                    )
                )
                is not None
                else 10**9
            )
        )

    ingredient_applied: list[dict] = []
    ingredient_skipped: list[dict] = []
    deduction_by_batch: dict[str, float] = {}

    # ------------------------------------------------------------------
    # Per-item deduction path: when the frontend sends explicit item_ids
    # and amounts, honour those exactly instead of re-matching by name.
    # ------------------------------------------------------------------
    use_item_deductions = (
        isinstance(payload.item_deductions, list) and len(payload.item_deductions) > 0
    )

    if use_item_deductions:
        for deduction in payload.item_deductions:
            if not isinstance(deduction, dict):
                continue
            item_id = str(deduction.get("item_id") or "")
            amount = float(deduction.get("amount") or 0.0)
            unit = normalize_unit(str(deduction.get("unit") or "ea"))

            if not item_id or amount <= 0:
                continue

            batch = batch_state.get(item_id)
            if not batch:
                # Item not found in this household's active inventory — skip silently
                continue

            deduct_conv = to_base(amount, unit)
            if deduct_conv is None:
                ingredient_skipped.append(
                    {"item_id": item_id, "reason": "unit_not_supported", "unit": unit}
                )
                continue

            _deduct_kind, deduct_base = deduct_conv
            have_base = float(batch["remaining_base_qty"])
            # Clamp deduction to available quantity
            deduct_base = min(deduct_base, have_base)
            if deduct_base <= 1e-9:
                continue

            batch["remaining_base_qty"] = max(0.0, have_base - deduct_base)
            deduction_by_batch[item_id] = float(deduction_by_batch.get(item_id, 0.0)) + deduct_base
            ingredient_applied.append(
                {
                    "ingredient": batch["row"].get("display_name")
                    or batch["row"].get("canonical_name")
                    or item_id,
                    "inventory_key": batch["key"],
                    "requested_amount": round(amount, 4),
                    "requested_unit": unit,
                    "deducted_ratio": 1.0,
                    "fully_covered": True,
                    "batches": [
                        {
                            "item_id": item_id,
                            "inventory_name": batch["row"].get("display_name")
                            or batch["row"].get("canonical_name"),
                            "deducted_base": round(deduct_base, 6),
                            "inventory_unit": batch["unit"],
                        }
                    ],
                }
            )

    else:
        # ------------------------------------------------------------------
        # Legacy name-matching path (when item_deductions is absent/empty).
        # ------------------------------------------------------------------
        for ing in ingredients:
            if not isinstance(ing, dict):
                continue
            name_raw = (
                ing.get("name")
                or ing.get("originalName")
                or ing.get("original")
                or "Unknown ingredient"
            )
            amount = float(ing.get("amount") or 0.0)
            unit = normalize_unit(ing.get("unit") or "ea")
            needed_amount = amount * scale
            if needed_amount <= 0:
                ingredient_skipped.append(
                    {"ingredient": name_raw, "reason": "non_positive_amount", "needed_amount": 0}
                )
                continue
            need_conv = to_base(needed_amount, unit)
            if need_conv is None:
                ingredient_skipped.append(
                    {"ingredient": name_raw, "reason": "unit_not_supported", "unit": unit}
                )
                continue
            need_kind, need_base = need_conv

            inv_key = find_inventory_key(str(name_raw), inv_keys)
            if not inv_key:
                ingredient_skipped.append(
                    {
                        "ingredient": name_raw,
                        "reason": "not_found_in_inventory",
                        "needed_amount": round(needed_amount, 4),
                        "unit": unit,
                    }
                )
                continue

            candidate_batches = [
                bid
                for bid in batches_by_key.get(inv_key, [])
                if bid in batch_state and batch_state[bid]["kind"] == need_kind
            ]
            if len(candidate_batches) == 0:
                ingredient_skipped.append(
                    {
                        "ingredient": name_raw,
                        "reason": "unit_kind_mismatch",
                        "inventory_key": inv_key,
                        "needed_amount": round(needed_amount, 4),
                        "unit": unit,
                    }
                )
                continue

            remaining_need = need_base
            consumed_from_batches = []
            for batch_id in candidate_batches:
                batch = batch_state[batch_id]
                have_base = float(batch["remaining_base_qty"])
                if have_base <= 1e-9:
                    continue
                deduct_base = min(have_base, remaining_need)
                if deduct_base <= 1e-9:
                    continue
                batch["remaining_base_qty"] = max(0.0, have_base - deduct_base)
                deduction_by_batch[batch_id] = (
                    float(deduction_by_batch.get(batch_id, 0.0)) + deduct_base
                )
                consumed_from_batches.append(
                    {
                        "item_id": batch_id,
                        "inventory_name": batch["row"].get("display_name")
                        or batch["row"].get("canonical_name"),
                        "deducted_base": round(deduct_base, 6),
                        "inventory_unit": batch["unit"],
                    }
                )
                remaining_need -= deduct_base
                if remaining_need <= 1e-9:
                    break

            deducted_base_total = need_base - max(remaining_need, 0.0)
            deducted_ratio = deducted_base_total / need_base if need_base > 0 else 0.0
            if deducted_base_total <= 1e-9:
                ingredient_skipped.append(
                    {
                        "ingredient": name_raw,
                        "reason": "insufficient_inventory",
                        "inventory_key": inv_key,
                        "needed_amount": round(needed_amount, 4),
                        "unit": unit,
                    }
                )
                continue

            ingredient_applied.append(
                {
                    "ingredient": name_raw,
                    "inventory_key": inv_key,
                    "requested_amount": round(needed_amount, 4),
                    "requested_unit": unit,
                    "deducted_ratio": round(deducted_ratio, 4),
                    "fully_covered": math.isclose(deducted_ratio, 1.0, rel_tol=1e-6, abs_tol=1e-6),
                    "batches": consumed_from_batches,
                }
            )
            if remaining_need > 1e-9:
                ingredient_skipped.append(
                    {
                        "ingredient": name_raw,
                        "reason": "partially_covered",
                        "inventory_key": inv_key,
                        "shortfall_base": round(remaining_need, 6),
                    }
                )

    inventory_updates: list[dict] = []
    update_errors: list[dict] = []
    for batch_id, deducted_base in deduction_by_batch.items():
        batch = batch_state.get(batch_id)
        if not batch:
            continue
        original_base = float(batch["original_base_qty"])
        unit_to_base = float(batch["unit_to_base"] or 1.0)
        deducted_qty = deducted_base / unit_to_base
        remaining_base = max(0.0, original_base - deducted_base)
        remaining_qty = remaining_base / unit_to_base
        row = batch["row"]

        if remaining_base <= 1e-9:
            patch_r = requests.patch(
                f"{m.SUPABASE_URL}/rest/v1/inventory_items?id=eq.{batch_id}",
                headers={
                    **headers,
                    "Content-Type": "application/json",
                    "Prefer": "return=representation",
                },
                json={"status": "consumed"},
                timeout=8,
            )
            if patch_r.status_code != 200:
                update_errors.append(
                    {
                        "item_id": batch_id,
                        "reason": "failed_to_mark_consumed",
                        "status": patch_r.status_code,
                    }
                )
                continue
            inventory_updates.append(
                {
                    "item_id": batch_id,
                    "action": "marked_consumed",
                    "deducted_quantity": round(deducted_qty, 4),
                    "unit": batch["unit"],
                }
            )
            continue

        # Split partial consumption into one consumed row and one remaining active row.
        patch_r = requests.patch(
            f"{m.SUPABASE_URL}/rest/v1/inventory_items?id=eq.{batch_id}",
            headers={
                **headers,
                "Content-Type": "application/json",
                "Prefer": "return=representation",
            },
            json={"status": "consumed", "quantity": round(deducted_qty, 6)},
            timeout=8,
        )
        if patch_r.status_code != 200:
            update_errors.append(
                {
                    "item_id": batch_id,
                    "reason": "failed_to_convert_partial_to_consumed",
                    "status": patch_r.status_code,
                }
            )
            continue

        insert_body = {
            "household_id": row.get("household_id"),
            "canonical_name": row.get("canonical_name"),
            "display_name": row.get("display_name"),
            "category": row.get("category"),
            "category_id": row.get("category_id"),
            "quantity": round(remaining_qty, 6),
            "unit": batch["unit"],
            "purchase_date": row.get("purchase_date"),
            "expiration_date": row.get("expiration_date"),
            "status": "active",
            "created_by": row.get("created_by") or user_id,
        }
        post_r = requests.post(
            f"{m.SUPABASE_URL}/rest/v1/inventory_items",
            headers={
                **headers,
                "Content-Type": "application/json",
                "Prefer": "return=representation",
            },
            json=insert_body,
            timeout=8,
        )
        if post_r.status_code not in (200, 201):
            update_errors.append(
                {
                    "item_id": batch_id,
                    "reason": "failed_to_create_remaining_active_item",
                    "status": post_r.status_code,
                }
            )
            continue

        created = post_r.json()
        created_id = (
            str(created[0].get("id"))
            if isinstance(created, list) and created and created[0].get("id")
            else None
        )
        inventory_updates.append(
            {
                "item_id": batch_id,
                "action": "split_partial_consumption",
                "deducted_quantity": round(deducted_qty, 4),
                "remaining_quantity": round(remaining_qty, 4),
                "unit": batch["unit"],
                "remaining_item_id": created_id,
            }
        )

    ok = len(update_errors) == 0

    return {
        "ok": ok,
        "message": "Recipe ingredients consumed from inventory."
        if len(inventory_updates) > 0
        else "No inventory items were consumed for this recipe.",
        "recipe_id": recipe_id,
        "recipe_title": recipe.get("title"),
        "recipe_servings": recipe_servings,
        "requested_servings": payload.servings,
        "scale_factor": round(scale, 4),
        "ingredient_source": ingredient_source,
        "inventory_updates": inventory_updates,
        "ingredients_applied": ingredient_applied,
        "ingredients_skipped": ingredient_skipped,
        "update_errors": update_errors,
    }
