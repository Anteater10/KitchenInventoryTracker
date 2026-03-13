# backend/app/api/households.py - household CRUD, memberships, inventory, stats, expiring recipes

import time
from datetime import datetime, timedelta
import logging
import requests
from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from app.services.categories import decorate_items_with_category_labels, ensure_default_categories

router = APIRouter()
logger = logging.getLogger(__name__)

# Cache for /recipes/expiring — keyed by "{household_id}:{window_days}:{number}:{inventory_fingerprint}"
EXPIRING_RECIPES_CACHE_TTL_SECONDS = 15 * 60
_expiring_recipes_cache: dict[str, dict] = {}


# Import from main for test patch compatibility (tests patch app.main.X)
def _main():
    import app.main as m

    return m


class CreateHouseholdBody(BaseModel):
    name: str = Field(..., min_length=1)


class JoinHouseholdBody(BaseModel):
    invite_code: str = Field(..., min_length=1)


@router.post("")
def create_household(payload: CreateHouseholdBody, request: Request):
    """Create a household and an owner membership. Returns the new household with a unique invite_code."""
    m = _main()
    if not m.SUPABASE_KEY:
        return {"ok": False, "message": "Backend missing SUPABASE_SERVICE_ROLE_KEY"}
    user_id = m.get_user_id(request)
    if not user_id:
        return JSONResponse(
            status_code=401, content={"ok": False, "message": "Missing or invalid authorization"}
        )
    try:
        invite_code = m.ensure_unique_invite_code()
    except RuntimeError as e:
        return JSONResponse(status_code=500, content={"ok": False, "message": str(e)})
    name = payload.name.strip()
    r = requests.post(
        f"{m.SUPABASE_URL}/rest/v1/households",
        headers={
            "apikey": m.SUPABASE_KEY,
            "Authorization": f"Bearer {m.SUPABASE_KEY}",
            "Content-Type": "application/json",
            "Prefer": "return=representation",
        },
        json={"name": name, "created_by": user_id, "invite_code": invite_code},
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
        f"{m.SUPABASE_URL}/rest/v1/household_memberships",
        headers={
            "apikey": m.SUPABASE_KEY,
            "Authorization": f"Bearer {m.SUPABASE_KEY}",
            "Content-Type": "application/json",
            "Prefer": "return=minimal",
        },
        json={"household_id": household_id, "user_id": user_id, "role": "owner"},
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


@router.post("/join")
def join_household(payload: JoinHouseholdBody, request: Request):
    """Join a household by invite code."""
    m = _main()
    user_id = m.get_user_id(request)
    if not user_id:
        return JSONResponse(
            status_code=401, content={"ok": False, "message": "Missing or invalid authorization"}
        )
    if not m.SUPABASE_KEY:
        return JSONResponse(
            status_code=500,
            content={"ok": False, "message": "Backend missing SUPABASE_SERVICE_ROLE_KEY"},
        )
    code = payload.invite_code.strip().upper()
    r = requests.get(
        f"{m.SUPABASE_URL}/rest/v1/households?invite_code=eq.{code}&select=id,name",
        headers={"apikey": m.SUPABASE_KEY, "Authorization": f"Bearer {m.SUPABASE_KEY}"},
        timeout=5,
    )
    if r.status_code != 200:
        return {"ok": False, "message": "Failed to look up household", "status": r.status_code}
    rows = r.json()
    if not rows:
        return JSONResponse(
            status_code=404, content={"ok": False, "message": "Invalid or expired invite code"}
        )
    household = rows[0]
    household_id = household["id"]
    member_r = requests.post(
        f"{m.SUPABASE_URL}/rest/v1/household_memberships",
        headers={
            "apikey": m.SUPABASE_KEY,
            "Authorization": f"Bearer {m.SUPABASE_KEY}",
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
            content={"ok": False, "message": "You are already a member of this household"},
        )
    return {
        "ok": False,
        "message": "Failed to join household",
        "supabase_status": member_r.status_code,
        "supabase_error": member_r.text,
    }


@router.patch("/{household_id}/invite-code")
def generate_household_invite_code(household_id: str, request: Request):
    """Generate an invite code for an existing household that has none."""
    m = _main()
    user_id = m.get_user_id(request)
    if not user_id:
        return JSONResponse(
            status_code=401, content={"ok": False, "message": "Missing or invalid authorization"}
        )
    if not m.SUPABASE_KEY:
        return JSONResponse(
            status_code=500,
            content={"ok": False, "message": "Backend missing SUPABASE_SERVICE_ROLE_KEY"},
        )
    mem_r = requests.get(
        f"{m.SUPABASE_URL}/rest/v1/household_memberships?household_id=eq.{household_id}&user_id=eq.{user_id}&select=household_id",
        headers={"apikey": m.SUPABASE_KEY, "Authorization": f"Bearer {m.SUPABASE_KEY}"},
        timeout=5,
    )
    if mem_r.status_code != 200 or len(mem_r.json()) == 0:
        return JSONResponse(
            status_code=403,
            content={"ok": False, "message": "You are not a member of this household"},
        )
    h_r = requests.get(
        f"{m.SUPABASE_URL}/rest/v1/households?id=eq.{household_id}&select=id,name,invite_code",
        headers={"apikey": m.SUPABASE_KEY, "Authorization": f"Bearer {m.SUPABASE_KEY}"},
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
        invite_code = m.ensure_unique_invite_code()
    except RuntimeError as e:
        return JSONResponse(status_code=500, content={"ok": False, "message": str(e)})
    patch_r = requests.patch(
        f"{m.SUPABASE_URL}/rest/v1/households?id=eq.{household_id}",
        headers={
            "apikey": m.SUPABASE_KEY,
            "Authorization": f"Bearer {m.SUPABASE_KEY}",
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


@router.delete("/{household_id}")
def delete_household(household_id: str, request: Request):
    """Delete a household. Only the owner may do this."""
    m = _main()
    user_id = m.get_user_id(request)
    if not user_id:
        return JSONResponse(
            status_code=401, content={"ok": False, "message": "Missing or invalid authorization"}
        )
    if not m.SUPABASE_KEY:
        return JSONResponse(
            status_code=500,
            content={"ok": False, "message": "Backend missing SUPABASE_SERVICE_ROLE_KEY"},
        )
    role = m.get_user_role_in_household(user_id, household_id)
    if role != "owner":
        return JSONResponse(
            status_code=403,
            content={"ok": False, "message": "Only the owner can delete this household."},
        )
    h_r = requests.get(
        f"{m.SUPABASE_URL}/rest/v1/households?id=eq.{household_id}&select=id",
        headers={"apikey": m.SUPABASE_KEY, "Authorization": f"Bearer {m.SUPABASE_KEY}"},
        timeout=5,
    )
    if h_r.status_code != 200 or not h_r.json():
        return JSONResponse(
            status_code=404, content={"ok": False, "message": "Household not found."}
        )
    requests.delete(
        f"{m.SUPABASE_URL}/rest/v1/household_memberships?household_id=eq.{household_id}",
        headers={
            "apikey": m.SUPABASE_KEY,
            "Authorization": f"Bearer {m.SUPABASE_KEY}",
            "Prefer": "return=minimal",
        },
        timeout=8,
    )
    del_r = requests.delete(
        f"{m.SUPABASE_URL}/rest/v1/households?id=eq.{household_id}",
        headers={
            "apikey": m.SUPABASE_KEY,
            "Authorization": f"Bearer {m.SUPABASE_KEY}",
            "Prefer": "return=minimal",
        },
        timeout=8,
    )
    if del_r.status_code not in (200, 204):
        return JSONResponse(
            status_code=500, content={"ok": False, "message": "Failed to delete household."}
        )
    return {"ok": True, "message": "Household deleted successfully."}


@router.post("/{household_id}/leave")
def leave_household(household_id: str, request: Request):
    """Leave a household. Owners must transfer ownership first."""
    m = _main()
    user_id = m.get_user_id(request)
    if not user_id:
        return JSONResponse(
            status_code=401, content={"ok": False, "message": "Missing or invalid authorization"}
        )
    if not m.SUPABASE_KEY:
        return JSONResponse(
            status_code=500,
            content={"ok": False, "message": "Backend missing SUPABASE_SERVICE_ROLE_KEY"},
        )
    role = m.get_user_role_in_household(user_id, household_id)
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
        f"{m.SUPABASE_URL}/rest/v1/household_memberships?household_id=eq.{household_id}&user_id=eq.{user_id}",
        headers={
            "apikey": m.SUPABASE_KEY,
            "Authorization": f"Bearer {m.SUPABASE_KEY}",
            "Prefer": "return=minimal",
        },
        timeout=8,
    )
    if del_r.status_code not in (200, 204):
        return JSONResponse(
            status_code=500, content={"ok": False, "message": "Failed to leave household."}
        )
    return {"ok": True, "message": "You have left the household."}


class TransferOwnershipBody(BaseModel):
    target_user_id: str = Field(..., min_length=1)


@router.post("/{household_id}/transfer-ownership")
def transfer_ownership(household_id: str, payload: TransferOwnershipBody, request: Request):
    """Transfer household ownership from the current owner to another member."""
    m = _main()
    user_id = m.get_user_id(request)
    if not user_id:
        return JSONResponse(
            status_code=401, content={"ok": False, "message": "Missing or invalid authorization"}
        )
    if not m.SUPABASE_KEY:
        return JSONResponse(
            status_code=500,
            content={"ok": False, "message": "Backend missing SUPABASE_SERVICE_ROLE_KEY"},
        )
    role = m.get_user_role_in_household(user_id, household_id)
    if role != "owner":
        return JSONResponse(
            status_code=403,
            content={"ok": False, "message": "Only the owner can transfer ownership."},
        )
    if payload.target_user_id == user_id:
        return JSONResponse(
            status_code=400,
            content={"ok": False, "message": "You are already the owner."},
        )
    target_role = m.get_user_role_in_household(payload.target_user_id, household_id)
    if target_role is None:
        return JSONResponse(
            status_code=404,
            content={"ok": False, "message": "Target user is not a member of this household."},
        )
    svc = {
        "apikey": m.SUPABASE_KEY,
        "Authorization": f"Bearer {m.SUPABASE_KEY}",
        "Content-Type": "application/json",
        "Prefer": "return=minimal",
    }
    demote_r = requests.patch(
        f"{m.SUPABASE_URL}/rest/v1/household_memberships?household_id=eq.{household_id}&user_id=eq.{user_id}",
        headers=svc,
        json={"role": "member"},
        timeout=8,
    )
    if demote_r.status_code not in (200, 204):
        return JSONResponse(
            status_code=500,
            content={"ok": False, "message": "Failed to demote current owner."},
        )
    promote_r = requests.patch(
        f"{m.SUPABASE_URL}/rest/v1/household_memberships?household_id=eq.{household_id}&user_id=eq.{payload.target_user_id}",
        headers=svc,
        json={"role": "owner"},
        timeout=8,
    )
    if promote_r.status_code not in (200, 204):
        # Attempt rollback: re-promote original owner
        requests.patch(
            f"{m.SUPABASE_URL}/rest/v1/household_memberships?household_id=eq.{household_id}&user_id=eq.{user_id}",
            headers=svc,
            json={"role": "owner"},
            timeout=8,
        )
        return JSONResponse(
            status_code=500,
            content={
                "ok": False,
                "message": "Failed to promote target user. Ownership rolled back.",
            },
        )
    return {"ok": True, "message": "Ownership transferred successfully."}


class UpdateMemberRoleBody(BaseModel):
    role: str = Field(..., pattern="^(member|viewer)$")


@router.patch("/{household_id}/members/{target_user_id}")
def update_member_role(
    household_id: str, target_user_id: str, payload: UpdateMemberRoleBody, request: Request
):
    """Update the role of a household member. Only the owner may do this."""
    m = _main()
    user_id = m.get_user_id(request)
    if not user_id:
        return JSONResponse(
            status_code=401, content={"ok": False, "message": "Missing or invalid authorization"}
        )
    if not m.SUPABASE_KEY:
        return JSONResponse(
            status_code=500,
            content={"ok": False, "message": "Backend missing SUPABASE_SERVICE_ROLE_KEY"},
        )
    role = m.get_user_role_in_household(user_id, household_id)
    if role != "owner":
        return JSONResponse(
            status_code=403,
            content={"ok": False, "message": "Only the owner can update member roles."},
        )
    if target_user_id == user_id:
        return JSONResponse(
            status_code=400,
            content={"ok": False, "message": "Use transfer ownership instead."},
        )
    target_role = m.get_user_role_in_household(target_user_id, household_id)
    if target_role is None:
        return JSONResponse(
            status_code=404,
            content={"ok": False, "message": "Target user is not a member of this household."},
        )
    svc = {
        "apikey": m.SUPABASE_KEY,
        "Authorization": f"Bearer {m.SUPABASE_KEY}",
        "Content-Type": "application/json",
        "Prefer": "return=minimal",
    }
    patch_r = requests.patch(
        f"{m.SUPABASE_URL}/rest/v1/household_memberships?household_id=eq.{household_id}&user_id=eq.{target_user_id}",
        headers=svc,
        json={"role": payload.role},
        timeout=8,
    )
    if patch_r.status_code not in (200, 204):
        return JSONResponse(
            status_code=500,
            content={"ok": False, "message": "Failed to update member role."},
        )
    return {"ok": True, "message": f"Role updated to {payload.role}."}


@router.delete("/{household_id}/members/{target_user_id}")
def remove_member(household_id: str, target_user_id: str, request: Request):
    """Remove a member from a household. Only the owner may do this."""
    m = _main()
    user_id = m.get_user_id(request)
    if not user_id:
        return JSONResponse(
            status_code=401, content={"ok": False, "message": "Missing or invalid authorization"}
        )
    if not m.SUPABASE_KEY:
        return JSONResponse(
            status_code=500,
            content={"ok": False, "message": "Backend missing SUPABASE_SERVICE_ROLE_KEY"},
        )
    role = m.get_user_role_in_household(user_id, household_id)
    if role != "owner":
        return JSONResponse(
            status_code=403,
            content={"ok": False, "message": "Only the owner can remove members."},
        )
    if target_user_id == user_id:
        return JSONResponse(
            status_code=400,
            content={"ok": False, "message": "You cannot remove yourself from the household."},
        )
    target_role = m.get_user_role_in_household(target_user_id, household_id)
    if target_role is None:
        return JSONResponse(
            status_code=404,
            content={"ok": False, "message": "Target user is not a member of this household."},
        )
    svc = {
        "apikey": m.SUPABASE_KEY,
        "Authorization": f"Bearer {m.SUPABASE_KEY}",
        "Content-Type": "application/json",
        "Prefer": "return=minimal",
    }
    del_r = requests.delete(
        f"{m.SUPABASE_URL}/rest/v1/household_memberships?household_id=eq.{household_id}&user_id=eq.{target_user_id}",
        headers=svc,
        timeout=8,
    )
    if del_r.status_code not in (200, 204):
        return JSONResponse(
            status_code=500,
            content={"ok": False, "message": "Failed to remove member."},
        )
    return {"ok": True, "message": "Member removed from household."}


@router.get("/{household_id}/members")
def get_household_members(household_id: str, request: Request):
    """Return members of a household with display names and emails."""
    m = _main()
    user_id = m.get_user_id(request)
    if not user_id:
        return JSONResponse(
            status_code=401,
            content={"ok": False, "message": "Missing or invalid authorization"},
        )
    if not m.SUPABASE_KEY:
        return JSONResponse(
            status_code=500,
            content={"ok": False, "message": "Backend missing SUPABASE_SERVICE_ROLE_KEY"},
        )

    role = m.get_user_role_in_household(user_id, household_id)
    if role is None:
        return JSONResponse(
            status_code=403,
            content={"ok": False, "message": "Not a member of this household"},
        )

    mem_r = requests.get(
        f"{m.SUPABASE_URL}/rest/v1/household_memberships?household_id=eq.{household_id}&select=user_id,role",
        headers={"apikey": m.SUPABASE_KEY, "Authorization": f"Bearer {m.SUPABASE_KEY}"},
        timeout=5,
    )
    if mem_r.status_code != 200:
        return JSONResponse(
            status_code=502,
            content={"ok": False, "message": "Failed to fetch members"},
        )

    memberships = mem_r.json()
    user_ids = [mem["user_id"] for mem in memberships]

    profiles_by_id: dict = {}
    avatars_by_id: dict = {}
    if user_ids:
        ids_param = ",".join(user_ids)
        prof_r = requests.get(
            f"{m.SUPABASE_URL}/rest/v1/profiles?user_id=in.({ids_param})&select=user_id,display_name,avatar_url",
            headers={"apikey": m.SUPABASE_KEY, "Authorization": f"Bearer {m.SUPABASE_KEY}"},
            timeout=5,
        )
        if prof_r.status_code == 200:
            for p in prof_r.json():
                profiles_by_id[p["user_id"]] = (p.get("display_name") or "").strip() or None
                avatar = (p.get("avatar_url") or "").strip()
                if avatar:
                    avatars_by_id[p["user_id"]] = avatar

    emails_by_id: dict = {}
    for uid in user_ids:
        auth_r = requests.get(
            f"{m.SUPABASE_URL}/auth/v1/admin/users/{uid}",
            headers={"apikey": m.SUPABASE_KEY, "Authorization": f"Bearer {m.SUPABASE_KEY}"},
            timeout=5,
        )
        if auth_r.status_code == 200:
            emails_by_id[uid] = auth_r.json().get("email")

    members = [
        {
            "user_id": uid,
            "display_name": profiles_by_id.get(uid),
            "email": emails_by_id.get(uid),
            "role": mem["role"],
            "avatar_url": avatars_by_id.get(uid),
        }
        for mem, uid in zip(memberships, user_ids)
    ]

    return {"ok": True, "members": members}


@router.get("/{household_id}/activity")
def get_household_activity(
    household_id: str,
    request: Request,
    offset: int = 0,
    limit: int = 50,
):
    """Return a paginated activity feed of inventory events for a household."""
    m = _main()
    user_id = m.get_user_id(request)
    if not user_id:
        return JSONResponse(
            status_code=401,
            content={"ok": False, "message": "Missing or invalid authorization"},
        )
    if not m.SUPABASE_KEY:
        return JSONResponse(
            status_code=500,
            content={"ok": False, "message": "Backend missing SUPABASE_SERVICE_ROLE_KEY"},
        )
    role = m.get_user_role_in_household(user_id, household_id)
    if role is None:
        return JSONResponse(
            status_code=403,
            content={"ok": False, "message": "Not a member of this household"},
        )
    limit = min(max(1, limit), 100)
    events_r = requests.get(
        f"{m.SUPABASE_URL}/rest/v1/inventory_events"
        f"?household_id=eq.{household_id}"
        f"&select=id,item_id,event_type,delta_quantity,unit,performed_by,notes,created_at"
        f"&order=created_at.desc"
        f"&offset={offset}"
        f"&limit={limit}",
        headers={"apikey": m.SUPABASE_KEY, "Authorization": f"Bearer {m.SUPABASE_KEY}"},
        timeout=8,
    )
    if events_r.status_code != 200:
        return JSONResponse(
            status_code=502,
            content={"ok": False, "message": "Failed to fetch activity feed"},
        )
    events = events_r.json() if isinstance(events_r.json(), list) else []

    # Batch-resolve performed_by → display names from profiles
    performer_ids = list({ev.get("performed_by") for ev in events if ev.get("performed_by")})
    names_by_performer: dict = {}
    if performer_ids and m.SUPABASE_KEY:
        ids_param = ",".join(performer_ids)
        prof_r = requests.get(
            f"{m.SUPABASE_URL}/rest/v1/profiles?user_id=in.({ids_param})&select=user_id,display_name",
            headers={"apikey": m.SUPABASE_KEY, "Authorization": f"Bearer {m.SUPABASE_KEY}"},
            timeout=5,
        )
        if prof_r.status_code == 200:
            for p in prof_r.json():
                name = (p.get("display_name") or "").strip()
                if name:
                    names_by_performer[p["user_id"]] = name

    # Batch-resolve item_id → display names from inventory_items
    item_ids = list({ev.get("item_id") for ev in events if ev.get("item_id")})
    names_by_item: dict = {}
    if item_ids and m.SUPABASE_KEY:
        ids_param = ",".join(item_ids)
        items_r = requests.get(
            f"{m.SUPABASE_URL}/rest/v1/inventory_items?id=in.({ids_param})&select=id,display_name",
            headers={"apikey": m.SUPABASE_KEY, "Authorization": f"Bearer {m.SUPABASE_KEY}"},
            timeout=5,
        )
        if items_r.status_code == 200:
            for it in items_r.json():
                display = (it.get("display_name") or "").strip()
                if display:
                    names_by_item[it["id"]] = display

    for ev in events:
        ev["performer_display_name"] = names_by_performer.get(ev.get("performed_by"))
        ev["item_display_name"] = names_by_item.get(ev.get("item_id"))

    return {
        "ok": True,
        "household_id": household_id,
        "offset": offset,
        "limit": limit,
        "events": events,
    }


@router.get("/{household_id}/inventory")
def get_household_inventory(household_id: str, request: Request):
    m = _main()
    headers, error = m.get_user_headers(request)
    if error:
        return error
    r = requests.get(
        f"{m.SUPABASE_URL}/rest/v1/inventory_items?household_id=eq.{household_id}&status=eq.active&select=id,household_id,display_name,canonical_name,quantity,unit,purchase_date,expiration_date,category,category_id,status,created_by,created_at",
        headers=headers,
        timeout=5,
    )
    if r.status_code != 200:
        return {"ok": False, "error": "Failed to fetch inventory", "status": r.status_code}
    items = r.json()
    categories, _ = ensure_default_categories(household_id)
    if categories:
        items = decorate_items_with_category_labels(items, categories)

    # Resolve created_by → display name + avatar_url (profile data)
    creator_ids = list({it.get("created_by") for it in items if it.get("created_by")})
    names_by_id: dict = {}
    avatars_by_id: dict = {}
    if creator_ids and m.SUPABASE_KEY:
        ids_param = ",".join(creator_ids)
        prof_r = requests.get(
            f"{m.SUPABASE_URL}/rest/v1/profiles?user_id=in.({ids_param})&select=user_id,display_name,avatar_url",
            headers={"apikey": m.SUPABASE_KEY, "Authorization": f"Bearer {m.SUPABASE_KEY}"},
            timeout=5,
        )
        if prof_r.status_code == 200:
            for p in prof_r.json():
                name = (p.get("display_name") or "").strip()
                if name:
                    names_by_id[p["user_id"]] = name
                avatar_url = (p.get("avatar_url") or "").strip()
                if avatar_url:
                    avatars_by_id[p["user_id"]] = avatar_url

        # Creators without a profile display_name remain unnamed.
        # Previously this made N individual auth API calls to get email prefixes —
        # that N+1 pattern is removed in favor of the batch profiles fetch above.

    for it in items:
        it["added_by_display_name"] = (
            names_by_id.get(it.get("created_by")) if it.get("created_by") else None
        )
        it["added_by_avatar_url"] = (
            avatars_by_id.get(it.get("created_by")) if it.get("created_by") else None
        )
    return {"ok": True, "household_id": household_id, "items": items}


@router.get("/{household_id}/stats/last-7-days")
def get_household_stats_last_7_days(household_id: str, request: Request):
    """Return 7-day consumption and waste statistics for a household."""
    m = _main()
    headers, error = m.get_user_headers(request)
    if error:
        return error
    seven_days_ago = (datetime.now() - timedelta(days=7)).strftime("%Y-%m-%dT%H:%M:%S")
    try:
        r = requests.get(
            f"{m.SUPABASE_URL}/rest/v1/inventory_items"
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
            content={"ok": False, "error": "Failed to reach database", "message": str(e)},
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
            by_cat.keys(), key=lambda c: sum(float(x.get("quantity") or 0) for x in by_cat[c])
        )
        best_items = by_cat[best_cat]
        best_qty = sum(float(x.get("quantity") or 0) for x in best_items)
        best_unit = most_common_unit(best_items)
        display = (best_items[0].get("display_name") or best_cat).strip()
        display = display.title() if display else best_cat.title()
        most_wasted = {
            "canonical_name": best_cat,
            "display_name": display,
            "quantity": best_qty,
            "unit": best_unit,
            "message": f"You wasted {best_qty} {best_unit} of {display} this week",
        }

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

    quickly_consumed: list[dict] = []
    if consumed:
        try:
            quick_threshold_days = 2
            quick_items: list[dict] = []
            for x in consumed:
                created_s, updated_s = x.get("created_at"), x.get("updated_at")
                if not created_s or not updated_s:
                    continue
                try:
                    created = datetime.fromisoformat(created_s.replace("Z", "+00:00"))
                    updated = datetime.fromisoformat(updated_s.replace("Z", "+00:00"))
                    if created.tzinfo:
                        created = created.replace(tzinfo=None)
                    if updated.tzinfo:
                        updated = updated.replace(tzinfo=None)
                    if (updated - created).days <= quick_threshold_days:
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

    consumed_tuples = [
        (
            (item.get("canonical_name") or "").strip(),
            float(item.get("quantity") or 0) or 0.0,
            (item.get("unit") or "ea").strip(),
        )
        for item in consumed
    ]
    m.prefetch_prices_for_items(consumed_tuples)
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
            price_info = m.get_estimated_price(name=canonical, qty=qty, unit=unit)
            value = price_info.get("price") if isinstance(price_info, dict) else None
            if isinstance(value, (int, float)) and value > 0:
                money_saved_estimate += float(value)
                priced_count += 1
        except Exception as e:
            logger.warning("Failed to estimate price for consumed item %s: %s", item.get("id"), e)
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
        "all_consumed_items": [
            {
                "display_name": (
                    item.get("display_name") or item.get("canonical_name") or ""
                ).strip(),
                "quantity": float(item.get("quantity") or 0),
                "unit": (item.get("unit") or "ea").strip(),
            }
            for item in consumed
            if (item.get("display_name") or item.get("canonical_name"))
        ],
    }


@router.get("/{household_id}/recipes/expiring")
def recipes_using_expiring_inventory(
    household_id: str,
    request: Request,
    window_days: int = 7,
    number: int = 10,
    ranking: int = 1,
    max_seed_ingredients: int = 8,
):
    """Return recipes using household items expiring within window_days."""
    m = _main()
    missing = m.require_spoonacular_key()
    if missing:
        return missing
    headers, error = m.get_user_headers(request)
    if error:
        return JSONResponse(status_code=401, content=error)
    inv = requests.get(
        f"{m.SUPABASE_URL}/rest/v1/inventory_items"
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
    inventory_items = inv.json() if isinstance(inv.json(), list) else []

    # Build inventory fingerprint — sorted item IDs + quantities.
    # Same inventory = same fingerprint = cache hit (skip Spoonacular).
    inv_fingerprint = ",".join(
        sorted(f"{it.get('id')}:{it.get('quantity')}" for it in inventory_items)
    )
    cache_key = f"{household_id}:{window_days}:{number}:{inv_fingerprint}"
    now = time.time()
    cached = _expiring_recipes_cache.get(cache_key)
    if cached and float(cached.get("expires_at") or 0) > now:
        return cached["response"]

    from app.utils.expiration import list_expiring_items
    from app.services.inventory_match import (
        build_inventory_totals,
        recipe_has_sufficient_inventory,
        find_inventory_key,
        normalize_ingredient_name,
    )

    expiring_items = list_expiring_items(inventory_items, threshold_days=window_days)
    if not expiring_items:
        inventory_items_sorted = sorted(
            [it for it in inventory_items if it.get("expiration_date")],
            key=lambda it: it.get("expiration_date", ""),
        )
        expiring_items = inventory_items_sorted[:max_seed_ingredients]

    if not expiring_items:
        return {"ok": True, "household_id": household_id, "window_days": window_days, "results": []}
    expiring_items.sort(key=lambda it: it.get("days_left", 10**9))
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
            "apiKey": m.SPOONACULAR_API_KEY,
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
    candidates = spoon.json() if isinstance(spoon.json(), list) else []
    inv_totals = build_inventory_totals(inventory_items)
    all_keys = list(inv_totals.keys())
    expiring_keys = {
        normalize_ingredient_name(it.get("canonical_name") or it.get("display_name"))
        for it in expiring_items
        if (it.get("canonical_name") or it.get("display_name"))
    }
    tier1, tier2, tier3 = [], [], []
    for recipe in candidates:
        used = recipe.get("usedIngredients") or []
        used_names = [(u.get("name") or u.get("original") or "").strip().lower() for u in used]
        uses_expiring = [
            uname
            for uname in used_names
            if (inv_key := find_inventory_key(uname, all_keys)) and inv_key in expiring_keys
        ]

        out = dict(recipe)
        out["kit_expiring"] = {
            "uses_expiring": uses_expiring,
            "seed_ingredients": seed_names,
            "window_days": window_days,
        }
        ok_qty, _ = recipe_has_sufficient_inventory(recipe, inv_totals)
        if uses_expiring and ok_qty:
            tier1.append(out)
        elif uses_expiring:
            tier2.append(out)
        elif ok_qty and recipe.get("usedIngredientCount", 0) > 0:
            tier3.append(out)

    for tier in (tier1, tier2, tier3):
        tier.sort(
            key=lambda x: (
                len(x["kit_expiring"]["uses_expiring"]),
                x.get("usedIngredientCount", 0),
            ),
            reverse=True,
        )
    results = (tier1 + tier2 + tier3)[:number]
    response = {
        "ok": True,
        "household_id": household_id,
        "window_days": window_days,
        "seed_ingredients": seed_names,
        "results": results,
    }
    _expiring_recipes_cache[cache_key] = {
        "response": response,
        "expires_at": now + EXPIRING_RECIPES_CACHE_TTL_SECONDS,
    }
    return response
