"""Site logo served from our own server (no dependency on the old Emergent CDN).

GET /api/brand/logo returns, in order:
1. the logo the super admin uploaded (Admin > System Settings > Brand), else
2. our saved copy of the original GoBnB logo (copied once from the old CDN and kept
   in MongoDB, so after the first request the CDN is never used again), else
3. a redirect to the original logo (only if the copy could not be made yet).
"""
import logging
import os
from datetime import datetime, timezone

import httpx
from bson import Binary
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import RedirectResponse, Response

from server import User, db, get_current_user

logger = logging.getLogger("brand")
router = APIRouter(prefix="/api")

LEGACY_LOGO_URL = os.environ.get(
    "LEGACY_LOGO_URL",
    "https://customer-assets.emergentagent.com/job_rentals-gobnb/artifacts/qjzvg2xq_GOBnb.png")
MAX_LOGO_BYTES = 1024 * 1024
TYPES = {"image/png", "image/jpeg", "image/webp"}


def _sniff(data: bytes) -> str:
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "image/png"
    if data[:3] == b"\xff\xd8\xff":
        return "image/jpeg"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return ""


def _serve(row: dict) -> Response:
    return Response(content=bytes(row["data"]), media_type=row.get("content_type") or "image/png",
                    headers={"Cache-Control": "public, max-age=3600"})


async def _copy_legacy_logo():
    try:
        async with httpx.AsyncClient(timeout=10, follow_redirects=True) as c:
            r = await c.get(LEGACY_LOGO_URL)
        ctype = _sniff(r.content) if r.status_code == 200 else ""
        if not ctype or len(r.content) > 5 * MAX_LOGO_BYTES:
            return None
        row = {"_id": "brand_logo_default", "data": Binary(r.content), "content_type": ctype,
               "source": LEGACY_LOGO_URL, "saved_at": datetime.now(timezone.utc).isoformat()}
        await db.settings.replace_one({"_id": "brand_logo_default"}, row, upsert=True)
        logger.info("Saved a local copy of the GoBnB logo")
        return row
    except Exception as e:
        logger.warning(f"Could not copy the logo: {e.__class__.__name__}")
        return None


@router.get("/brand/logo")
async def brand_logo():
    row = await db.settings.find_one({"_id": "brand_logo"})
    if row and row.get("data"):
        return _serve(row)
    row = await db.settings.find_one({"_id": "brand_logo_default"}) or await _copy_legacy_logo()
    if row and row.get("data"):
        return _serve(row)
    return RedirectResponse(LEGACY_LOGO_URL, status_code=302)


def _super(u: User):
    if u.role != "super_admin":
        raise HTTPException(status_code=403, detail="Super Admin access required")


@router.get("/admin/settings/brand")
async def get_brand(current_user: User = Depends(get_current_user)):
    _super(current_user)
    custom = await db.settings.find_one({"_id": "brand_logo"}, {"content_type": 1, "updated_at": 1, "size": 1})
    saved = await db.settings.find_one({"_id": "brand_logo_default"}, {"saved_at": 1})
    return {"custom_logo": bool(custom), "updated_at": (custom or {}).get("updated_at"),
            "original_saved": bool(saved), "logo_url": "/api/brand/logo"}


@router.post("/admin/settings/brand/logo")
async def upload_logo(file: UploadFile = File(...), current_user: User = Depends(get_current_user)):
    _super(current_user)
    data = await file.read(MAX_LOGO_BYTES + 1)
    if len(data) > MAX_LOGO_BYTES:
        raise HTTPException(status_code=400, detail="Logo must be smaller than 1 MB")
    ctype = _sniff(data)
    if ctype not in TYPES:
        raise HTTPException(status_code=400, detail="Please upload a PNG, JPG or WEBP image")
    await db.settings.replace_one({"_id": "brand_logo"}, {
        "_id": "brand_logo", "data": Binary(data), "content_type": ctype, "size": len(data),
        "updated_at": datetime.now(timezone.utc).isoformat(), "updated_by": str(current_user.id)}, upsert=True)
    return await get_brand(current_user)


@router.delete("/admin/settings/brand/logo")
async def reset_logo(current_user: User = Depends(get_current_user)):
    _super(current_user)
    await db.settings.delete_one({"_id": "brand_logo"})
    return await get_brand(current_user)


async def warm_logo_copy():
    if not await db.settings.find_one({"_id": "brand_logo_default"}, {"_id": 1}):
        await _copy_legacy_logo()
