# backend/app/api/receipts.py - receipt upload and scan (homography + future OCR)

from fastapi import APIRouter, Request, UploadFile, File
from fastapi.responses import JSONResponse

router = APIRouter()


def _main():
    import app.main as m
    return m


@router.post("/scan")
async def scan_receipt(request: Request, image: UploadFile = File(...)):
    """
    Accept a receipt image, flatten it via homography (deskew), then return parsed line items.
    Response shape: { items: [ { name, quantity?, unit?, ... } ], purchase_date? }
    OCR is optional; when not implemented, items may be empty.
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
        image_for_ocr = warped if warped is not None else content
    except Exception:
        image_for_ocr = content
    # TODO: run OCR on image_for_ocr and parse into line items
    # For now return empty items; mobile will show list (empty) or fall back to onSuccess
    return {
        "ok": True,
        "items": [],
        "purchase_date": None,
    }
