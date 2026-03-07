# backend/app/api/receipts.py

from fastapi import APIRouter, Request, UploadFile, File
from fastapi.responses import JSONResponse

router = APIRouter()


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
    try:
        from app.services.receipt_image import flatten_receipt

        warped = flatten_receipt(content)
        image_for_vision = warped if warped is not None else content
    except Exception:
        image_for_vision = content

    mime = image.content_type or "image/jpeg"
    if mime not in ("image/jpeg", "image/png", "image/webp"):
        mime = "image/jpeg"

    from app.services.receipt_vision import parse_receipt_image

    result = parse_receipt_image(image_for_vision, mime_type=mime)
    items = result.get("items") or []
    purchase_date = result.get("purchase_date")

    return {
        "ok": True,
        "items": items,
        "purchase_date": purchase_date,
    }
