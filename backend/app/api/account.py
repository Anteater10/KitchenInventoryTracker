# backend/app/api/account.py - account management (delete account)

import requests
from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

router = APIRouter()


def _main():
    import app.main as m

    return m


@router.delete("")
def delete_account(request: Request):
    """Delete the authenticated user's account. Requires transferring/deleting owned households first."""
    m = _main()
    if not m.SUPABASE_URL or not m.SUPABASE_KEY:
        return JSONResponse(
            status_code=500,
            content={
                "ok": False,
                "message": "Backend missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY",
            },
        )

    user_id = m.get_user_id(request)
    if not user_id:
        return JSONResponse(
            status_code=401,
            content={"ok": False, "message": "Missing or invalid authorization"},
        )

    # Block deletion if user still owns any households
    owner_r = requests.get(
        f"{m.SUPABASE_URL}/rest/v1/household_memberships?user_id=eq.{user_id}&role=eq.owner&select=household_id",
        headers={"apikey": m.SUPABASE_KEY, "Authorization": f"Bearer {m.SUPABASE_KEY}"},
        timeout=8,
    )
    if owner_r.status_code == 200:
        try:
            owner_rows = owner_r.json()
            if isinstance(owner_rows, list) and len(owner_rows) > 0:
                return JSONResponse(
                    status_code=403,
                    content={
                        "ok": False,
                        "message": "Transfer ownership or delete your households before deleting your account.",
                    },
                )
        except (ValueError, TypeError):
            pass

    requests.delete(
        f"{m.SUPABASE_URL}/rest/v1/household_memberships?user_id=eq.{user_id}",
        headers={
            "apikey": m.SUPABASE_KEY,
            "Authorization": f"Bearer {m.SUPABASE_KEY}",
            "Prefer": "return=minimal",
        },
        timeout=8,
    )
    requests.delete(
        f"{m.SUPABASE_URL}/rest/v1/profiles?user_id=eq.{user_id}",
        headers={
            "apikey": m.SUPABASE_KEY,
            "Authorization": f"Bearer {m.SUPABASE_KEY}",
            "Prefer": "return=minimal",
        },
        timeout=8,
    )

    admin_del = requests.delete(
        f"{m.SUPABASE_URL}/auth/v1/admin/users/{user_id}",
        headers={
            "apikey": m.SUPABASE_KEY,
            "Authorization": f"Bearer {m.SUPABASE_KEY}",
        },
        timeout=8,
    )

    if admin_del.status_code not in (200, 204):
        return JSONResponse(
            status_code=500,
            content={
                "ok": False,
                "message": "Failed to delete auth user",
                "supabase_status": admin_del.status_code,
                "supabase_error": admin_del.text,
            },
        )

    return {"ok": True, "message": "Account deleted."}
