# backend/app/services/categories.py - category logic for inventory (Supabase-backed)

from __future__ import annotations

from typing import Any, Optional
import requests
from fastapi.responses import JSONResponse


# Import config from main (loaded after dotenv)
def _config():
    import app.main as m

    return m


# Constants
CATEGORY_NAME_MAX_LENGTH = 40
UNCATEGORIZED_LABEL = "Other"  # Single catch-all; replaces legacy "Uncategorized"
LEGACY_UNCATEGORIZED_VALUES = {"", "other", "uncategorized"}
DEFAULT_CATEGORY_NAMES = ("Produce", "Protein", "Dairy", "Pantry", "Snack", "Beverage", "Other")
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
    m = _config()
    r = requests.get(
        f"{m.SUPABASE_URL}/rest/v1/inventory_categories",
        params={
            "household_id": f"eq.{household_id}",
            "select": "id,household_id,name",
        },
        headers=m.get_service_headers(),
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

    m = _config()
    existing_lower = {str(c.get("name") or "").strip().lower() for c in categories if c.get("name")}
    missing = [name for name in DEFAULT_CATEGORY_NAMES if name.lower() not in existing_lower]
    if not missing:
        return categories, None

    headers = {
        **m.get_service_headers(),
        "Content-Type": "application/json",
        "Prefer": "return=minimal",
    }
    for default_name in missing:
        insert_r = requests.post(
            f"{m.SUPABASE_URL}/rest/v1/inventory_categories",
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
