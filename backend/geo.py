"""Place search for the host "Set location on map" step.

GET /api/geo/search?q=... turns an address / city / pincode into map points.
It asks OpenStreetMap's free Nominatim service (no API key), from our server so
the request carries a proper User-Agent (their usage policy) and so the phone
apps never call a third-party host directly. Results are cached in memory and
requests are spaced to at most one per second, as the policy asks.
"""
import asyncio
import logging
import os
import time

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query

from server import User, get_current_user

logger = logging.getLogger("geo")
router = APIRouter(prefix="/api")

NOMINATIM_URL = os.environ.get("NOMINATIM_URL", "https://nominatim.openstreetmap.org/search")
USER_AGENT = os.environ.get("GEO_USER_AGENT", "GoBnB/1.0 (+https://gobnb.co.in)")
CACHE_MAX = 2000

_cache: dict = {}
_lock = asyncio.Lock()
_last_call = 0.0


async def _nominatim(q: str) -> list:
    global _last_call
    key = q.lower()
    if key in _cache:
        return _cache[key]
    async with _lock:
        if key in _cache:
            return _cache[key]
        wait = 1.0 - (time.monotonic() - _last_call)
        if wait > 0:
            await asyncio.sleep(wait)
        try:
            async with httpx.AsyncClient(timeout=8, headers={"User-Agent": USER_AGENT}) as client:
                r = await client.get(NOMINATIM_URL, params={
                    "q": q, "format": "jsonv2", "limit": 5, "countrycodes": "in", "accept-language": "en"})
            r.raise_for_status()
            rows = r.json()
        except (httpx.HTTPError, ValueError) as e:
            logger.warning("geocode failed for %r: %s", q, e)
            raise HTTPException(status_code=502, detail="Map search is not available right now")
        finally:
            _last_call = time.monotonic()
    out = []
    for row in rows if isinstance(rows, list) else []:
        try:
            out.append({"lat": round(float(row["lat"]), 6), "lng": round(float(row["lon"]), 6),
                        "label": row.get("display_name", "")})
        except (KeyError, TypeError, ValueError):
            continue
    if len(_cache) >= CACHE_MAX:
        _cache.clear()
    _cache[key] = out
    return out


@router.get("/geo/search")
async def geo_search(q: str = Query(..., min_length=2, max_length=200),
                     current_user: User = Depends(get_current_user)):
    """Signed-in users only (hosts adding a listing), to keep the free service safe from abuse."""
    return {"results": await _nominatim(" ".join(q.split()))}
