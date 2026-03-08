# backend/app/api/receipts.py

from fastapi import APIRouter, Request, UploadFile, File
from fastapi.responses import JSONResponse
from app.services.receipt_vision import heif_to_jpeg

router = APIRouter()


def _is_heif(data: bytes) -> bool:
    if len(data) < 12:
        return False
    if data[4:8] != b"ftyp":
        return False
    return (
        b"heic" in data[8:24]
        or b"mif1" in data[8:24]
        or b"heix" in data[8:24]
        or b"msf1" in data[8:24]
    )


def _main():
    import app.main as m

    return m


@router.post("/scan")
async def scan_receipt(request: Request, image: UploadFile = File(...)):
    """
    Accept a receipt image, flatten via homography if possible, then parse with Gemini.
    Response: { ok, items: [ { name, quantity?, unit? } ], purchase_date? }
    """
    m = _main()
    headers, error = m.get_user_headers(request)
    if error:
        return JSONResponse(status_code=401, content=error)
    content = await image.read()
    if not content:
        return JSONResponse(
            status_code=400,
            content={"ok": False, "message": "Empty image", "items": []},
        )

    mime = (image.content_type or "image/jpeg").strip().lower()
    if mime in ("image/heic", "image/heif") or _is_heif(content):
        try:
            content = heif_to_jpeg(content)
            mime = "image/jpeg"
        except Exception:
            return JSONResponse(
                status_code=400,
                content={
                    "ok": False,
                    "message": "Could not process HEIC/HEIF image. Try JPEG or PNG.",
                    "items": [],
                },
            )
    if mime not in ("image/jpeg", "image/png", "image/webp"):
        mime = "image/jpeg"

    from app.services.receipt_vision import parse_receipt_image

    result = parse_receipt_image(content, mime_type=mime)
    items = result.get("items") or []
    purchase_date = result.get("purchase_date")

    return {
        "ok": True,
        "items": items,
        "purchase_date": purchase_date,
    }
