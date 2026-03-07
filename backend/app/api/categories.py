# backend/app/api/categories.py - category CRUD for households

import requests
from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from app.services.categories import (
    UNCATEGORIZED_LABEL,
    ensure_default_categories,
    is_default_category_name,
    validate_category_name_input,
)

router = APIRouter()


def _main():
    import app.main as m

    return m


class CreateCategoryBody(BaseModel):
    name: str = Field(..., min_length=1)


class RenameCategoryBody(BaseModel):
    name: str = Field(..., min_length=1)


@router.get("/{household_id}/categories")
def list_categories(household_id: str, request: Request):
    m = _main()
    headers, error = m.get_user_headers(request)
    if error:
        return error
    user_id = m.get_user_id(request)
    role = m.get_user_role_in_household(user_id, household_id) if user_id else None
    if role is None:
        return JSONResponse(
            status_code=403,
            content={"ok": False, "message": "You are not a member of this household."},
        )
    categories, fetch_error = ensure_default_categories(household_id)
    if categories is None:
        return JSONResponse(
            status_code=500,
            content={
                "ok": False,
                "message": "Failed to fetch categories.",
                "detail": fetch_error,
            },
        )
    return {"ok": True, "household_id": household_id, "categories": categories}


@router.post("/{household_id}/categories")
def create_category(household_id: str, payload: CreateCategoryBody, request: Request):
    m = _main()
    headers, error = m.get_user_headers(request)
    if error:
        return error
    user_id = m.get_user_id(request)
    role = m.get_user_role_in_household(user_id, household_id) if user_id else None
    if role not in ("owner", "member"):
        return JSONResponse(
            status_code=403,
            content={"ok": False, "message": "Viewers cannot manage categories."},
        )
    trimmed, validation_error = validate_category_name_input(payload.name)
    if validation_error:
        return JSONResponse(
            status_code=400,
            content={"ok": False, "message": validation_error},
        )
    if is_default_category_name(trimmed):
        return JSONResponse(
            status_code=409,
            content={
                "ok": False,
                "message": f'"{trimmed}" is a reserved default category name.',
            },
        )
    categories, _ = ensure_default_categories(household_id)
    if categories is not None:
        existing_lower = {
            str(c.get("name") or "").strip().lower() for c in categories if c.get("name")
        }
        if trimmed.lower() in existing_lower:
            return JSONResponse(
                status_code=409,
                content={
                    "ok": False,
                    "message": f'Category "{trimmed}" already exists in this household.',
                },
            )
    r = requests.post(
        f"{m.SUPABASE_URL}/rest/v1/inventory_categories",
        headers={
            **m.get_service_headers(),
            "Content-Type": "application/json",
            "Prefer": "return=representation",
        },
        json={"household_id": household_id, "name": trimmed},
        timeout=8,
    )
    if r.status_code not in (200, 201):
        return JSONResponse(
            status_code=r.status_code,
            content={"ok": False, "message": "Failed to create category.", "detail": r.text},
        )
    row = r.json()
    created = row[0] if isinstance(row, list) and row else row
    created["is_default"] = is_default_category_name(created.get("name"))
    return {"ok": True, "message": f'Category "{trimmed}" created.', "category": created}


@router.put("/{household_id}/categories/{category_id}")
def rename_category(
    household_id: str, category_id: str, payload: RenameCategoryBody, request: Request
):
    m = _main()
    headers, error = m.get_user_headers(request)
    if error:
        return error
    user_id = m.get_user_id(request)
    role = m.get_user_role_in_household(user_id, household_id) if user_id else None
    if role not in ("owner", "member"):
        return JSONResponse(
            status_code=403,
            content={"ok": False, "message": "Viewers cannot manage categories."},
        )
    trimmed, validation_error = validate_category_name_input(payload.name)
    if validation_error:
        return JSONResponse(
            status_code=400,
            content={"ok": False, "message": validation_error},
        )
    existing_r = requests.get(
        f"{m.SUPABASE_URL}/rest/v1/inventory_categories",
        params={
            "id": f"eq.{category_id}",
            "household_id": f"eq.{household_id}",
            "select": "id,name",
        },
        headers=m.get_service_headers(),
        timeout=5,
    )
    if existing_r.status_code != 200 or not existing_r.json():
        return JSONResponse(
            status_code=404,
            content={"ok": False, "message": "Category not found."},
        )
    old_row = existing_r.json()[0]
    if is_default_category_name(old_row.get("name")):
        return JSONResponse(
            status_code=403,
            content={"ok": False, "message": "Default categories cannot be renamed."},
        )
    categories, _ = ensure_default_categories(household_id)
    if categories is not None:
        existing_lower = {
            str(c.get("name") or "").strip().lower()
            for c in categories
            if c.get("name") and str(c.get("id")) != category_id
        }
        if trimmed.lower() in existing_lower:
            return JSONResponse(
                status_code=409,
                content={
                    "ok": False,
                    "message": f'Category "{trimmed}" already exists in this household.',
                },
            )
    r = requests.patch(
        f"{m.SUPABASE_URL}/rest/v1/inventory_categories?id=eq.{category_id}&household_id=eq.{household_id}",
        headers={
            **m.get_service_headers(),
            "Content-Type": "application/json",
            "Prefer": "return=representation",
        },
        json={"name": trimmed},
        timeout=8,
    )
    if r.status_code != 200 or not r.json():
        return JSONResponse(
            status_code=r.status_code,
            content={"ok": False, "message": "Failed to rename category.", "detail": r.text},
        )
    updated = r.json()[0]
    updated["is_default"] = is_default_category_name(updated.get("name"))
    return {"ok": True, "message": f'Category renamed to "{trimmed}".', "category": updated}


@router.delete("/{household_id}/categories/{category_id}")
def delete_category(household_id: str, category_id: str, request: Request):
    m = _main()
    headers, error = m.get_user_headers(request)
    if error:
        return error
    user_id = m.get_user_id(request)
    role = m.get_user_role_in_household(user_id, household_id) if user_id else None
    if role not in ("owner", "member"):
        return JSONResponse(
            status_code=403,
            content={"ok": False, "message": "Viewers cannot manage categories."},
        )
    existing_r = requests.get(
        f"{m.SUPABASE_URL}/rest/v1/inventory_categories",
        params={
            "id": f"eq.{category_id}",
            "household_id": f"eq.{household_id}",
            "select": "id,name",
        },
        headers=m.get_service_headers(),
        timeout=5,
    )
    if existing_r.status_code != 200 or not existing_r.json():
        return JSONResponse(
            status_code=404,
            content={"ok": False, "message": "Category not found."},
        )
    old_row = existing_r.json()[0]
    if is_default_category_name(old_row.get("name")):
        return JSONResponse(
            status_code=403,
            content={"ok": False, "message": "Default categories cannot be deleted."},
        )
    # Reassign items that use this category to uncategorized (null)
    reassign_r = requests.patch(
        f"{m.SUPABASE_URL}/rest/v1/inventory_items?category_id=eq.{category_id}",
        headers={
            **m.get_service_headers(),
            "Content-Type": "application/json",
            "Prefer": "return=representation",
        },
        json={"category_id": None, "category": UNCATEGORIZED_LABEL},
        timeout=8,
    )
    reassigned_count = 0
    if reassign_r.status_code == 200:
        try:
            reassigned = reassign_r.json()
            reassigned_count = len(reassigned) if isinstance(reassigned, list) else 0
        except (ValueError, TypeError):
            pass
    r = requests.delete(
        f"{m.SUPABASE_URL}/rest/v1/inventory_categories?id=eq.{category_id}&household_id=eq.{household_id}",
        headers={**m.get_service_headers(), "Prefer": "return=minimal"},
        timeout=8,
    )
    if r.status_code not in (200, 204):
        return JSONResponse(
            status_code=r.status_code,
            content={"ok": False, "message": "Failed to delete category.", "detail": r.text},
        )
    return {
        "ok": True,
        "message": f'Category "{old_row.get("name")}" deleted.',
        "deleted_id": category_id,
        "reassigned_items": reassigned_count,
    }
