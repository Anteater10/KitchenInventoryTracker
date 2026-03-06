# backend/app/api/auth.py - Google OAuth and app JWT
# Route handlers; auth logic (verify_google_id_token, create_app_jwt) lives in main for test compatibility.

import os

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

router = APIRouter()


class GoogleAuthRequest(BaseModel):
    id_token: str = Field(..., min_length=10)


@router.post("/google")
def auth_with_google(payload: GoogleAuthRequest, request: Request):
    """
    Exchange a Google ID token for an application JWT.
    - Verifies Google ID token (signature, aud, iss, exp)
    - Creates or retrieves a user using the sub claim
    - Returns an app JWT/session token
    """
    # Import here to avoid circular import; uses main's helpers for test patch compatibility
    import app.main as main_mod

    if os.getenv("KIT_REQUIRE_HTTPS", "1") == "1":
        scheme = request.url.scheme
        forwarded_proto = request.headers.get("x-forwarded-proto")
        if scheme != "https" and forwarded_proto != "https":
            raise HTTPException(status_code=403, detail="HTTPS is required")

    token_payload = main_mod.verify_google_id_token(payload.id_token)
    sub = token_payload.get("sub")
    if not sub:
        raise HTTPException(status_code=401, detail="Missing sub claim in ID token")

    email = token_payload.get("email")
    name = token_payload.get("name") or email or "Google User"
    picture = token_payload.get("picture")

    user = main_mod.APP_USERS.get(sub)
    is_new = False
    if user is None:
        is_new = True
        from datetime import datetime, timezone

        user = {
            "id": sub,
            "email": email,
            "name": name,
            "picture": picture,
            "created_at": datetime.now(tz=timezone.utc).isoformat(),
        }
        main_mod.APP_USERS[sub] = user

    app_jwt = main_mod.create_app_jwt(user_id=sub)
    return {
        "ok": True,
        "is_new_user": is_new,
        "user": user,
        "token": app_jwt,
        "token_type": "bearer",
        "expires_in_minutes": main_mod.APP_JWT_EXP_MINUTES,
    }
