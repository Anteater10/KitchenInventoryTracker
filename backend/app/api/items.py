# backend/app/api/items.py - item CRUD and batch add (routes under /items)

from datetime import date, timedelta
import logging
from typing import List, Optional
import requests
from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from app.services.categories import resolve_item_category

router = APIRouter()

_logger = logging.getLogger(__name__)


def _main():
    import app.main as m

    return m


def _write_event(
    m,
    household_id,
    item_id,
    event_type,
    performed_by,
    delta_quantity=None,
    unit=None,
    notes=None,
):
    """Best-effort event log write."""
    try:
        payload = {
            "household_id": household_id,
            "item_id": item_id,
            "event_type": event_type,
            "performed_by": performed_by,
        }
        if delta_quantity is not None:
            payload["delta_quantity"] = delta_quantity
        if unit is not None:
            payload["unit"] = unit
        if notes is not None:
            payload["notes"] = notes
        requests.post(
            f"{m.SUPABASE_URL}/rest/v1/inventory_events",
            headers={
                "apikey": m.SUPABASE_KEY,
                "Authorization": f"Bearer {m.SUPABASE_KEY}",
                "Content-Type": "application/json",
                "Prefer": "return=minimal",
            },
            json=payload,
            timeout=5,
        )
    except Exception as exc:
        _logger.warning("Failed to write inventory event: %s", exc)


class NewItemBody(BaseModel):
    household_id: str = Field(..., min_length=1)
    name: str = Field(..., min_length=1)
    category: str = "Other"
    category_id: Optional[str] = None
    quantity: float = Field(..., gt=0)
    unit: str = Field(..., min_length=1)
    purchase_date: Optional[date] = None
    expiration_date: Optional[date] = None


class UpdateItemBody(BaseModel):
    display_name: Optional[str] = None
    category: Optional[str] = None
    category_id: Optional[str] = None
    quantity: Optional[float] = None
    unit: Optional[str] = None
    purchase_date: Optional[date] = None
    expiration_date: Optional[date] = None
    status: Optional[str] = None


class ScannedItemSchema(BaseModel):
    name: str
    brand: Optional[str] = None
    quantity: float
    unit: str
    category: str
    expiration_date: Optional[str] = None
    purchase_date: Optional[str] = None


class BatchAddRequest(BaseModel):
    household_id: str
    items: List[ScannedItemSchema]


@router.post("")
def create_item(payload: NewItemBody, request: Request):
    m = _main()
    headers, error = m.get_user_headers(request)
    if error:
        return error
    user_id = m.get_user_id(request)
    role = m.get_user_role_in_household(user_id, payload.household_id) if user_id else None
    if role not in ("owner", "member"):
        return JSONResponse(
            status_code=403, content={"ok": False, "message": "Viewers cannot add or edit items."}
        )
    purchase_date = payload.purchase_date or date.today()
    expiration = payload.expiration_date
    if expiration is None:
        inferred_days = m.infer_default_expiration_days(payload.name.strip().lower())
        if inferred_days is not None:
            expiration = purchase_date + timedelta(days=inferred_days)
    resolved_category_id, resolved_category_name, cat_error = resolve_item_category(
        payload.household_id, payload.category_id, payload.category
    )
    if cat_error:
        return cat_error
    insert_body = {
        "household_id": payload.household_id,
        "canonical_name": payload.name.strip().lower(),
        "display_name": payload.name.strip(),
        "category": resolved_category_name,
        "category_id": resolved_category_id,
        "quantity": payload.quantity,
        "unit": payload.unit,
        "purchase_date": purchase_date.isoformat(),
        "expiration_date": expiration.isoformat() if expiration else None,
        "status": "active",
        "created_by": user_id,
    }
    svc = m.get_service_headers()
    r = requests.post(
        f"{m.SUPABASE_URL}/rest/v1/inventory_items",
        headers={**svc, "Content-Type": "application/json", "Prefer": "return=representation"},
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
    _write_event(
        m,
        household_id=payload.household_id,
        item_id=created_item["id"],
        event_type="created_from_receipt",
        performed_by=user_id,
        delta_quantity=payload.quantity,
        unit=payload.unit,
    )
    display_name = (created_item.get("display_name") or payload.name).strip()
    return {
        "ok": True,
        "message": f'Item "{display_name}" created successfully.',
        "item": created_item,
    }


@router.post("/batch")
def batch_add_items(payload: BatchAddRequest, request: Request):
    """Bulk add scanned items to a household. Requires owner/member role."""
    m = _main()
    headers, error = m.get_user_headers(request)
    if error:
        return error
    user_id = m.get_user_id(request)
    role = m.get_user_role_in_household(user_id, payload.household_id) if user_id else None
    if role not in ("owner", "member"):
        return JSONResponse(
            status_code=403, content={"ok": False, "message": "Viewers cannot add or edit items."}
        )
    if not m.SUPABASE_KEY:
        return JSONResponse(
            status_code=500,
            content={"ok": False, "message": "Backend missing SUPABASE_SERVICE_ROLE_KEY"},
        )
    insert_data = []
    for item in payload.items:
        insert_data.append(
            {
                "household_id": payload.household_id,
                "canonical_name": item.name.strip().lower(),
                "display_name": f"{item.brand} {item.name}".strip()
                if item.brand
                else item.name.strip(),
                "category": item.category,
                "quantity": item.quantity,
                "unit": item.unit,
                "status": "active",
                "created_by": user_id,
                "purchase_date": item.purchase_date or date.today().isoformat(),
                "expiration_date": item.expiration_date,
            }
        )
    r = requests.post(
        f"{m.SUPABASE_URL}/rest/v1/inventory_items",
        headers={
            "apikey": m.SUPABASE_KEY,
            "Authorization": f"Bearer {m.SUPABASE_KEY}",
            "Content-Type": "application/json",
            "Prefer": "return=representation",
        },
        json=insert_data,
        timeout=8,
    )
    if r.status_code not in (200, 201, 204):
        return JSONResponse(status_code=r.status_code, content={"ok": False, "message": r.text})
    created_items = r.json() if isinstance(r.json(), list) else []
    for item in created_items:
        _write_event(
            m,
            household_id=payload.household_id,
            item_id=item.get("id", ""),
            event_type="created_from_receipt",
            performed_by=user_id,
            delta_quantity=item.get("quantity"),
            unit=item.get("unit"),
        )
    return {"ok": True, "count": len(insert_data)}


@router.delete("/{item_id}")
def delete_item(item_id: str, request: Request):
    m = _main()
    headers, error = m.get_user_headers(request)
    if error:
        return error
    check = requests.get(
        f"{m.SUPABASE_URL}/rest/v1/inventory_items?id=eq.{item_id}&select=id,household_id,display_name",
        headers={"apikey": m.SUPABASE_KEY, "Authorization": f"Bearer {m.SUPABASE_KEY}"},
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
        return JSONResponse(status_code=404, content={"ok": False, "message": "Item was not found"})
    item_row = check.json()[0]
    item_household_id = item_row.get("household_id")
    user_id = m.get_user_id(request)
    role = (
        m.get_user_role_in_household(user_id, item_household_id)
        if user_id and item_household_id
        else None
    )
    if role not in ("owner", "member"):
        return JSONResponse(
            status_code=403, content={"ok": False, "message": "Viewers cannot delete items."}
        )
    svc = m.get_service_headers()
    r = requests.delete(
        f"{m.SUPABASE_URL}/rest/v1/inventory_items?id=eq.{item_id}",
        headers={**svc, "Prefer": "return=minimal"},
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
    return {
        "ok": True,
        "message": f'Item "{display_name}" has been deleted.'
        if display_name
        else "Item has been deleted.",
        "deleted_id": item_id,
    }


@router.put("/{item_id}")
def update_item(item_id: str, payload: UpdateItemBody, request: Request):
    m = _main()
    headers, error = m.get_user_headers(request)
    if error:
        return error
    check = requests.get(
        f"{m.SUPABASE_URL}/rest/v1/inventory_items?id=eq.{item_id}&select=id,household_id",
        headers={"apikey": m.SUPABASE_KEY, "Authorization": f"Bearer {m.SUPABASE_KEY}"},
        timeout=5,
    )
    if check.status_code != 200 or not check.json():
        return JSONResponse(status_code=404, content={"ok": False, "message": "Item was not found"})
    item_household_id = check.json()[0].get("household_id")
    user_id = m.get_user_id(request)
    role = (
        m.get_user_role_in_household(user_id, item_household_id)
        if user_id and item_household_id
        else None
    )
    if role not in ("owner", "member"):
        return JSONResponse(
            status_code=403, content={"ok": False, "message": "Viewers cannot edit items."}
        )
    update_data = payload.model_dump(exclude_unset=True)
    if "category_id" in update_data or "category" in update_data:
        resolved_id, resolved_name, cat_error = resolve_item_category(
            item_household_id,
            update_data.get("category_id"),
            update_data.get("category"),
        )
        if cat_error:
            return cat_error
        update_data["category_id"] = resolved_id
        update_data["category"] = resolved_name
    for key in ("purchase_date", "expiration_date"):
        val = update_data.get(key)
        if isinstance(val, date):
            update_data[key] = val.isoformat()
    svc = m.get_service_headers()
    r = requests.patch(
        f"{m.SUPABASE_URL}/rest/v1/inventory_items?id=eq.{item_id}&select=id,display_name,canonical_name,quantity,unit,purchase_date,expiration_date,category,category_id,status",
        headers={**svc, "Content-Type": "application/json", "Prefer": "return=representation"},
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
    new_status = update_data.get("status")
    if new_status in ("consumed", "discarded") and user_id:
        _write_event(
            m,
            household_id=item_household_id,
            item_id=item_id,
            event_type=new_status,
            performed_by=user_id,
            delta_quantity=updated_row.get("quantity"),
            unit=updated_row.get("unit"),
        )
    display_name = (updated_row.get("display_name") or "").strip()
    return {
        "ok": True,
        "message": f'Item "{display_name}" has been updated.'
        if display_name
        else "Item has been updated.",
        "item": updated_row,
    }
