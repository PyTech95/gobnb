"""
Host tools:
- Import a listing from another OTA (Airbnb, MakeMyTrip, Goibibo, Booking.com, Agoda...)
  by pasting its public link (or its text), so the "List your property" form is pre-filled.
- Calendar sync: iCal export of GoBnB bookings (paste into the other OTA) and automatic
  iCal import every 3 hours (blocks dates booked elsewhere).
- Host documents (ID / address / ownership proof) with AI verification.
- Admin: AI settings and the document review queue.

Honest limits: no OTA gives a public "export my listing" API to third parties.
The link import reads the public listing page (title, description, photos, address,
amenities, rating) the same way a browser does. Some sites (MakeMyTrip, Booking.com)
often block automated reads; then the host pastes the listing text instead.
"""
import asyncio
import base64
import html
import ipaddress
import json
import re
import secrets
import socket
import uuid
from datetime import datetime, timedelta, timezone
from html.parser import HTMLParser
from typing import List, Optional
from urllib.parse import urljoin, urlparse

import httpx
from bson import ObjectId
from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import Response
from motor.motor_asyncio import AsyncIOMotorGridFSBucket
from pydantic import BaseModel, Field

from server import User, has_perm, db, get_current_user, logger, oid, prop_query
from features import (PUBLIC_API_URL, _decrypt, _encrypt, _mask, _process_image, clean, fs_bucket,
                      notify, now_utc)
import ai_helper

router = APIRouter(prefix="/api")
docs_bucket = AsyncIOMotorGridFSBucket(db, bucket_name="host_documents")

BROWSER_UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
              "(KHTML, like Gecko) Chrome/131.0 Safari/537.36")

PLATFORMS = {
    "airbnb": "Airbnb", "makemytrip": "MakeMyTrip", "goibibo": "Goibibo", "booking": "Booking.com",
    "agoda": "Agoda", "expedia": "Expedia", "tripadvisor": "Tripadvisor", "oyorooms": "OYO",
    "vrbo": "Vrbo", "hostelworld": "Hostelworld", "google": "Google",
}

AMENITY_WORDS = {
    "wifi": "WiFi", "wi-fi": "WiFi", "internet": "WiFi", "air condition": "AC", " ac ": "AC",
    "kitchen": "Kitchen", "parking": "Free Parking", "pool": "Pool", "swimming": "Pool",
    "tv": "TV", "television": "TV", "washer": "Washing Machine", "washing machine": "Washing Machine",
    "geyser": "Hot Water", "hot water": "Hot Water", "breakfast": "Breakfast", "power backup": "Power Backup",
    "lift": "Lift", "elevator": "Lift", "gym": "Gym", "balcony": "Balcony", "garden": "Garden",
    "workspace": "Workspace", "fridge": "Refrigerator", "refrigerator": "Refrigerator", "heater": "Heater",
    "pet": "Pet Friendly", "bonfire": "Bonfire", "bbq": "BBQ", "barbecue": "BBQ", "housekeeping": "Housekeeping",
    "cctv": "CCTV", "first aid": "First Aid Kit", "smoke alarm": "Smoke Alarm", "fire extinguisher": "Fire Extinguisher",
}
PROPERTY_TYPES = ["Homestay", "Villa", "Apartment", "Resort", "Hotel", "Cottage", "Farmhouse", "Hostel", "Bungalow", "Camp"]


def now() -> datetime:
    return datetime.now(timezone.utc)


def platform_of(url: str) -> str:
    host = (urlparse(url).hostname or "").lower()
    for key, name in PLATFORMS.items():
        if key in host:
            return name
    return host.replace("www.", "") or "Website"


def _require_host(user: User):
    if user.role not in ("host", "super_admin"):
        raise HTTPException(status_code=403, detail="Host access required")


def _require_super(user: User):
    if user.role != "super_admin":
        raise HTTPException(status_code=403, detail="Super Admin access required")


async def _safe_url(url: str) -> str:
    """Only public http(s) addresses (no server-internal addresses)."""
    url = (url or "").strip()
    if not re.match(r"^https?://", url, re.I):
        url = "https://" + url
    p = urlparse(url)
    if p.scheme not in ("http", "https") or not p.hostname:
        raise HTTPException(status_code=400, detail="Please paste a full link, e.g. https://www.airbnb.co.in/rooms/123")
    try:
        infos = await asyncio.to_thread(socket.getaddrinfo, p.hostname, None)
    except socket.gaierror:
        raise HTTPException(status_code=400, detail="This website address could not be found")
    for info in infos:
        ip = ipaddress.ip_address(info[4][0])
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast:
            raise HTTPException(status_code=400, detail="This link is not allowed")
    return url


# ------------------------------------------------------------ page parsing

class _PageParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.meta, self.ld, self.text, self.title = {}, [], [], ""
        self._in_ld = self._in_title = False
        self._skip = 0
        self._buf = []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "meta":
            k = (a.get("property") or a.get("name") or "").lower()
            v = a.get("content")
            if k and v:
                self.meta.setdefault(k, [])
                self.meta[k].append(v)
        elif tag == "script":
            if (a.get("type") or "").lower() == "application/ld+json":
                self._in_ld, self._buf = True, []
            else:
                self._skip += 1
        elif tag in ("style", "noscript", "svg"):
            self._skip += 1
        elif tag == "title":
            self._in_title = True

    def handle_endtag(self, tag):
        if tag == "script":
            if self._in_ld:
                self.ld.append("".join(self._buf))
                self._in_ld = False
            elif self._skip:
                self._skip -= 1
        elif tag in ("style", "noscript", "svg") and self._skip:
            self._skip -= 1
        elif tag == "title":
            self._in_title = False

    def handle_data(self, data):
        if self._in_ld:
            self._buf.append(data)
        elif self._in_title:
            self.title += data
        elif not self._skip:
            t = data.strip()
            if t:
                self.text.append(t)


def _walk_ld(obj, out: list):
    if isinstance(obj, list):
        for o in obj:
            _walk_ld(o, out)
    elif isinstance(obj, dict):
        if "@graph" in obj:
            _walk_ld(obj["@graph"], out)
        out.append(obj)


def _num(v) -> Optional[float]:
    try:
        m = re.search(r"\d[\d,]*(\.\d+)?", str(v))
        return float(m.group(0).replace(",", "")) if m else None
    except Exception:
        return None


def _first(v):
    return v[0] if isinstance(v, list) and v else v


def _put(f: dict, k: str, v):
    if v not in (None, "", []) and not f.get(k):
        f[k] = v.strip() if isinstance(v, str) else v


def parse_listing_html(page: str, base_url: str) -> dict:
    p = _PageParser()
    try:
        p.feed(page)
    except Exception:
        pass
    f: dict = {"images": [], "amenities": []}
    meta = lambda k: (p.meta.get(k) or [None])[0]  # noqa: E731

    items: list = []
    for raw in p.ld:
        try:
            _walk_ld(json.loads(raw.strip()), items)
        except Exception:
            continue
    lodging = [i for i in items if any(t in str(i.get("@type", "")) for t in
               ("Lodging", "Hotel", "Accommodation", "VacationRental", "House", "Apartment", "Resort", "Hostel", "BedAndBreakfast", "Product", "Place"))]
    for it in lodging:
        _put(f, "title", it.get("name"))
        _put(f, "description", it.get("description"))
        imgs = it.get("image") or it.get("photo") or []
        for im in (imgs if isinstance(imgs, list) else [imgs]):
            u = im.get("url") or im.get("contentUrl") if isinstance(im, dict) else im
            if isinstance(u, str):
                f["images"].append(u)
        addr = _first(it.get("address"))
        if isinstance(addr, dict):
            _put(f, "address", addr.get("streetAddress"))
            _put(f, "city", addr.get("addressLocality"))
            _put(f, "state", addr.get("addressRegion"))
            _put(f, "pincode", addr.get("postalCode"))
        elif isinstance(addr, str):
            _put(f, "address", addr)
        geo = it.get("geo") or (it.get("containsPlace") or {}).get("geo") if isinstance(it.get("containsPlace"), dict) else it.get("geo")
        if isinstance(geo, dict):
            _put(f, "latitude", geo.get("latitude"))
            _put(f, "longitude", geo.get("longitude"))
        for a in it.get("amenityFeature") or []:
            name = a.get("name") if isinstance(a, dict) else a
            if isinstance(name, str) and (not isinstance(a, dict) or a.get("value", True) not in (False, "false")):
                f["amenities"].append(name)
        rating = it.get("aggregateRating")
        if isinstance(rating, dict):
            _put(f, "rating", _num(rating.get("ratingValue")))
            _put(f, "review_count", _num(rating.get("reviewCount") or rating.get("ratingCount")))
        occ = it.get("occupancy") or (it.get("containsPlace") or {}).get("occupancy") if isinstance(it.get("containsPlace"), dict) else it.get("occupancy")
        if isinstance(occ, dict):
            _put(f, "max_guests", _num(occ.get("maxValue") or occ.get("value")))
        if it.get("numberOfRooms"):
            _put(f, "bedrooms", _num(it.get("numberOfRooms")))
        offers = _first(it.get("offers"))
        if isinstance(offers, dict) and offers.get("price"):
            _put(f, "price_per_night", _num(offers.get("price")))
        elif it.get("priceRange"):
            _put(f, "price_per_night", _num(it.get("priceRange")))

    _put(f, "title", meta("og:title") or meta("twitter:title") or html.unescape(p.title.strip()) or None)
    _put(f, "description", meta("og:description") or meta("description") or meta("twitter:description"))
    for im in (p.meta.get("og:image") or []) + (p.meta.get("og:image:secure_url") or []) + (p.meta.get("twitter:image") or []):
        f["images"].append(im)
    if not f.get("latitude") and meta("place:location:latitude"):
        f["latitude"], f["longitude"] = meta("place:location:latitude"), meta("place:location:longitude")

    # Clean up
    seen, imgs = set(), []
    for u in f["images"]:
        u = urljoin(base_url, html.unescape(u.strip()))
        if u.startswith("http") and u not in seen and not re.search(r"(logo|icon|sprite|avatar|favicon)", u, re.I):
            seen.add(u)
            imgs.append(u)
    f["images"] = imgs[:15]
    extra = " ".join(x for x in (meta("og:title"), meta("og:description"), meta("description")) if x)
    f["page_text"] = (extra + " " + " ".join(p.text))[:20000]
    for k in ("max_guests", "bedrooms", "bathrooms", "review_count"):
        if isinstance(f.get(k), float):
            f[k] = int(f[k])
    return {k: v for k, v in f.items() if v not in (None, "", [])}


INDIAN_STATES = ["Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa", "Gujarat", "Haryana",
                 "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur",
                 "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana",
                 "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal", "Andaman and Nicobar", "Chandigarh", "Delhi",
                 "Jammu and Kashmir", "Ladakh", "Lakshadweep", "Puducherry"]


def heuristic_fill(f: dict) -> dict:
    """Guess numbers, type and amenities from the text when there is no AI."""
    text = " " + " ".join(str(f.get(k, "")) for k in ("title", "description", "page_text")).lower() + " "
    m = re.search(r"(\d+)\s*guests?", text)
    if m and not f.get("max_guests"):
        f["max_guests"] = int(m.group(1))
    m = re.search(r"(\d+)\s*(bedrooms?|bhk|rooms?)", text)
    if m and not f.get("bedrooms"):
        f["bedrooms"] = int(m.group(1))
    m = re.search(r"(\d+(\.\d)?)\s*(bathrooms?|baths?)", text)
    if m and not f.get("bathrooms"):
        f["bathrooms"] = int(float(m.group(1)))
    if not f.get("property_type"):
        for t in PROPERTY_TYPES:
            if t.lower() in text:
                f["property_type"] = t
                break
    found = set(f.get("amenities") or [])
    for word, name in AMENITY_WORDS.items():
        if word in text:
            found.add(name)
    f["amenities"] = sorted(found)
    if not f.get("state"):
        for st in INDIAN_STATES:
            if f" {st.lower()}" in text:
                f["state"] = st
                break
    if not f.get("city") and f.get("state"):
        raw = " ".join(str(f.get(k, "")) for k in ("title", "description", "page_text"))
        m = re.search(r"\bin\s+([A-Z][A-Za-z .'-]{2,30}?),\s*" + re.escape(f["state"]), raw)
        if m:
            f["city"] = m.group(1).strip()
        elif f["state"] in ("Goa", "Delhi", "Chandigarh", "Puducherry"):
            f["city"] = f["state"]
    if f.get("title"):
        # "Villa in Goa · ★4.9 · 3 bedrooms" -> keep the readable part
        f["title"] = re.split(r"\s[·|\-–]\s(?=.*(airbnb|makemytrip|goibibo|booking|agoda))", f["title"], flags=re.I)[0].strip()[:120]
    return f


LISTING_SCHEMA = {
    "type": "object",
    "additionalProperties": False,
    "properties": {
        "title": {"type": "string"},
        "description": {"type": "string"},
        "property_type": {"type": "string", "enum": PROPERTY_TYPES},
        "address": {"type": "string"}, "city": {"type": "string"}, "state": {"type": "string"},
        "pincode": {"type": "string"}, "landmark": {"type": "string"},
        "max_guests": {"type": "integer"}, "bedrooms": {"type": "integer"}, "bathrooms": {"type": "integer"},
        "price_per_night": {"type": "number"},
        "amenities": {"type": "array", "items": {"type": "string"}},
        "house_rules": {"type": "array", "items": {"type": "string"}},
        "check_in_time": {"type": "string"}, "check_out_time": {"type": "string"},
        "pets_allowed": {"type": "boolean"}, "smoking_allowed": {"type": "boolean"},
    },
    "required": ["title", "description", "property_type", "city", "state", "amenities"],
}


async def ai_structure(f: dict, source: str) -> Optional[dict]:
    known = {k: v for k, v in f.items() if k not in ("page_text", "images")}
    prompt = (
        f"Listing copied from {source}. Already extracted fields (may be incomplete):\n"
        f"{json.dumps(known, ensure_ascii=False)[:4000]}\n\nPage text:\n{f.get('page_text', '')[:15000]}\n\n"
        "Fill the listing fields for an Indian stays marketplace. Use only facts present above; "
        "use an empty string or 0 when unknown. Description: 60-150 words, friendly, in English, no prices, "
        "no mention of the other website. Times as HH:MM 24h. Amenities as short names like WiFi, AC, Kitchen, Free Parking, Pool."
    )
    return await ai_helper.ask_json(
        "You extract accurate property listing data. Never invent facts.",
        [{"type": "text", "text": prompt}], LISTING_SCHEMA, max_tokens=3000)


async def _rehost_images(urls: List[str], owner_id: str, request: Request) -> List[str]:
    """Copy imported photos into GoBnB storage, so the listing doesn't depend on the other site."""
    out = []
    base = PUBLIC_API_URL or str(request.base_url).rstrip("/")
    async with httpx.AsyncClient(timeout=15, follow_redirects=True, headers={"User-Agent": BROWSER_UA}) as c:
        for u in urls[:12]:
            try:
                await _safe_url(u)
                r = await c.get(u)
                if r.status_code != 200 or not r.headers.get("content-type", "").startswith("image/") or len(r.content) > 8_000_000:
                    continue
                data, ctype = await asyncio.to_thread(_process_image, r.content)
                fid = await fs_bucket.upload_from_stream(
                    "imported.jpg", data, metadata={"content_type": ctype, "owner_id": owner_id,
                                                     "source_url": u, "created_at": now_utc().isoformat()})
                out.append(f"{base}/api/uploads/{fid}")
            except Exception:
                continue
    return out


class ImportIn(BaseModel):
    url: Optional[str] = None
    text: Optional[str] = Field(default=None, max_length=30000)
    copy_photos: bool = True


@router.post("/host/import-listing")
async def import_listing(data: ImportIn, request: Request, current_user: User = Depends(get_current_user)):
    if not data.url and not (data.text and len(data.text.strip()) > 30):
        raise HTTPException(status_code=400, detail="Paste your listing link, or copy-paste the listing text")
    notes, fields, source, fetched = [], {}, "Pasted text", False
    if data.url:
        url = await _safe_url(data.url)
        source = platform_of(url)
        try:
            async with httpx.AsyncClient(timeout=20, follow_redirects=True, headers={
                    "User-Agent": BROWSER_UA, "Accept-Language": "en-IN,en;q=0.9",
                    "Accept": "text/html,application/xhtml+xml"}) as c:
                r = await c.get(url)
            if r.status_code == 200 and "html" in r.headers.get("content-type", ""):
                fields = parse_listing_html(r.text[:3_000_000], str(r.url))
                fetched = bool(fields.get("title") or fields.get("page_text"))
            else:
                notes.append(f"{source} did not share the page (status {r.status_code}).")
        except httpx.HTTPError:
            notes.append(f"Could not open the {source} page from our server.")
        if not fetched:
            notes.append("Tip: open your listing, select all text (Ctrl+A), copy and paste it in the box below, then import again.")
    if data.text:
        fields["page_text"] = (data.text.strip() + "\n" + fields.get("page_text", ""))[:20000]
        fields.setdefault("description", data.text.strip()[:1500])

    method = "page"
    if fields.get("page_text") or fields.get("title"):
        ai = await ai_structure(fields, source)
        if ai:
            method = "ai"
            for k, v in ai.items():
                if v not in (None, "", 0, []):
                    fields[k] = v
        else:
            fields = heuristic_fill(fields)
            if data.text and not fields.get("title"):
                fields["title"] = data.text.strip().splitlines()[0][:100]

    images = fields.pop("images", [])
    fields.pop("page_text", None)
    if images and data.copy_photos:
        fields["images"] = await _rehost_images(images, str(current_user.id), request)
        if len(fields["images"]) < len(images[:12]):
            notes.append(f"{len(fields['images'])} of {len(images[:12])} photos could be copied. Add the rest in the Photos step.")
    elif images:
        fields["images"] = images
    if not fields.get("images"):
        notes.append(("Pasted text has no photos." if not data.url else "Photos were not available from the link.")
                     + " Please upload them in the Photos step.")
    if fields.get("city") and not fields.get("address"):
        notes.append("Exact street address is hidden on most OTAs until booking. Please type it in the Location step.")

    filled = [k for k in ("title", "description", "property_type", "address", "city", "state", "pincode",
                          "max_guests", "bedrooms", "bathrooms", "price_per_night", "amenities", "images") if fields.get(k)]
    await db.listing_imports.insert_one({
        "id": str(uuid.uuid4()), "host_id": str(current_user.id), "url": data.url, "source": source,
        "method": method, "fields_filled": filled, "created_at": now_utc().isoformat()})
    return {"source": source, "method": method, "fields": fields, "filled": filled, "notes": notes,
            "ai": method == "ai", "ok": bool(filled)}


# ------------------------------------------------------------ calendar sync

def _ics_escape(s: str) -> str:
    return (s or "").replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,").replace("\n", "\\n")


async def _property_for_host(property_id: str, user: User) -> dict:
    prop = await db.properties.find_one(prop_query(property_id))
    if not prop or (str(prop.get("host_id")) != str(user.id) and user.role != "super_admin"):
        raise HTTPException(status_code=404, detail="Property not found")
    return prop


@router.get("/host/properties/{property_id}/calendar-link")
async def calendar_link(property_id: str, request: Request, current_user: User = Depends(get_current_user)):
    """The GoBnB calendar URL the host pastes into Airbnb / MakeMyTrip / Booking.com (Import calendar)."""
    _require_host(current_user)
    prop = await _property_for_host(property_id, current_user)
    token = prop.get("ical_token")
    if not token:
        token = secrets.token_urlsafe(18)
        await db.properties.update_one({"_id": prop["_id"]}, {"$set": {"ical_token": token}})
    base = PUBLIC_API_URL or str(request.base_url).rstrip("/")
    return {"url": f"{base}/api/ical/{prop['_id']}/{token}.ics"}


@router.get("/ical/{property_id}/{token}.ics")
async def ical_export(property_id: str, token: str):
    prop = await db.properties.find_one(prop_query(property_id))
    if not prop or not token or prop.get("ical_token") != token:
        raise HTTPException(status_code=404, detail="Not found")
    pid = str(prop["_id"])
    ids = list({pid, str(prop.get("id") or pid)})
    lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//GoBnB//Calendar//EN", "CALSCALE:GREGORIAN",
             f"X-WR-CALNAME:{_ics_escape('GoBnB - ' + prop.get('title', 'Property'))}"]
    stamp = now().strftime("%Y%m%dT%H%M%SZ")
    async for b in db.bookings.find({"property_id": {"$in": ids}, "status": {"$in": ["confirmed", "pending", "completed"]}}):
        ci, co = str(b.get("check_in", ""))[:10].replace("-", ""), str(b.get("check_out", ""))[:10].replace("-", "")
        if len(ci) == 8 and len(co) == 8:
            lines += ["BEGIN:VEVENT", f"UID:gobnb-{b['_id']}@gobnb", f"DTSTAMP:{stamp}",
                      f"DTSTART;VALUE=DATE:{ci}", f"DTEND;VALUE=DATE:{co}", "SUMMARY:GoBnB booking", "END:VEVENT"]
    # Dates the host blocked by hand on GoBnB (not the ones imported from other OTAs, to avoid loops)
    async for d in db.blocked_dates.find({"property_id": {"$in": ids}, "source": {"$in": ["manual", "gobnb"]}}):
        s, e = str(d.get("start_date", ""))[:10].replace("-", ""), str(d.get("end_date", ""))[:10].replace("-", "")
        if len(s) == 8 and len(e) == 8:
            lines += ["BEGIN:VEVENT", f"UID:gobnb-block-{d.get('id') or d['_id']}@gobnb", f"DTSTAMP:{stamp}",
                      f"DTSTART;VALUE=DATE:{s}", f"DTEND;VALUE=DATE:{e}", "SUMMARY:Not available", "END:VEVENT"]
    lines.append("END:VCALENDAR")
    return Response("\r\n".join(lines) + "\r\n", media_type="text/calendar",
                    headers={"Cache-Control": "no-cache", "Content-Disposition": "inline; filename=gobnb.ics"})


async def sync_ical_connection(conn: dict) -> dict:
    from icalendar import Calendar
    imported, errors = 0, []
    try:
        url = await _safe_url(conn["ical_url"])
        async with httpx.AsyncClient(timeout=30, follow_redirects=True, headers={"User-Agent": BROWSER_UA}) as c:
            r = await c.get(url)
            r.raise_for_status()
        cal = Calendar.from_ical(r.text)
        uids = []
        for comp in cal.walk("VEVENT"):
            s, e = comp.get("dtstart"), comp.get("dtend")
            if not s:
                continue
            sd = s.dt
            ed = e.dt if e else sd + timedelta(days=1)
            uid = str(comp.get("uid", f"{sd}-{ed}"))
            uids.append(uid)
            await db.blocked_dates.update_one(
                {"source_uid": uid, "property_id": conn["property_id"]},
                {"$set": {"property_id": conn["property_id"], "host_id": conn["host_id"], "source": conn["platform"],
                          "connection_id": conn["id"], "source_uid": uid, "start_date": sd.isoformat(), "end_date": ed.isoformat(),
                          "summary": str(comp.get("summary", "Blocked")), "synced_at": now_utc().isoformat()},
                 "$setOnInsert": {"id": str(uuid.uuid4())}},
                upsert=True)
            imported += 1
        # Remove dates that the other OTA freed (cancelled bookings)
        await db.blocked_dates.delete_many({"connection_id": conn["id"], "source_uid": {"$nin": uids}})
    except HTTPException as e:
        errors.append(e.detail)
    except Exception as e:
        errors.append(f"{e.__class__.__name__}: {str(e)[:150]}")
    await db.ota_connections.update_one({"id": conn["id"]}, {"$set": {
        "last_sync": now_utc().isoformat(), "status": "error" if errors else "active",
        "events_imported": imported, "sync_errors": errors}})
    return {"events_imported": imported, "errors": errors}


async def _auto_sync_loop():
    await asyncio.sleep(60)
    while True:
        try:
            async for conn in db.ota_connections.find({"ical_url": {"$nin": [None, ""]}}):
                await sync_ical_connection(conn)
        except Exception as e:
            logger.warning(f"iCal auto-sync failed: {e}")
        await asyncio.sleep(3 * 3600)


# ------------------------------------------------------------ host documents

DOC_TYPES = {
    "id_proof": "Government photo ID (Aadhaar, PAN, Passport, Driving Licence, Voter ID)",
    "address_proof": "Address proof (electricity bill, bank statement, rent agreement, Aadhaar)",
    "ownership_proof": "Property ownership or authority proof (sale deed, property tax receipt, lease or NOC, hotel licence)",
    "business_proof": "Business registration (GST certificate, trade licence, FSSAI, Udyam)",
}
DOC_MAX = 10 * 1024 * 1024
DOC_TYPES_ALLOWED = {"image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "application/pdf"}

VERIFY_SCHEMA = {
    "type": "object",
    "additionalProperties": False,
    "properties": {
        "document_kind": {"type": "string"},
        "matches_requested_type": {"type": "boolean"},
        "name_on_document": {"type": "string"},
        "name_matches_host": {"type": "boolean"},
        "address_on_document": {"type": "string"},
        "is_legible": {"type": "boolean"},
        "signs_of_tampering": {"type": "boolean"},
        "expiry_date": {"type": "string"},
        "is_expired": {"type": "boolean"},
        "id_last4": {"type": "string"},
        "verdict": {"type": "string", "enum": ["verified", "needs_review", "rejected"]},
        "confidence": {"type": "number"},
        "reasons": {"type": "array", "items": {"type": "string"}},
        "message_for_host": {"type": "string"},
    },
    "required": ["document_kind", "matches_requested_type", "is_legible", "signs_of_tampering", "verdict",
                 "confidence", "reasons", "message_for_host"],
}


async def _verify_document(doc_id: str):
    doc = await db.host_documents.find_one({"id": doc_id})
    if not doc:
        return
    host = await db.users.find_one({"_id": oid(doc["host_id"])}) or {}
    try:
        stream = await docs_bucket.open_download_stream(ObjectId(doc["file_id"]))
        raw = await stream.read()
    except Exception:
        return
    if not await ai_helper.ai_enabled():
        await db.host_documents.update_one({"id": doc_id}, {"$set": {
            "status": "needs_review", "ai": None,
            "check_note": "AI verification is off. Our team will check this document within 24 hours."}})
        return
    if doc["content_type"] == "application/pdf":
        block = {"type": "document", "source": {"type": "base64", "media_type": "application/pdf",
                                                 "data": base64.standard_b64encode(raw).decode()}}
    else:
        block = {"type": "image", "source": {"type": "base64", "media_type": "image/jpeg",
                                              "data": base64.standard_b64encode(raw).decode()}}
    prop_txt = ""
    if doc.get("property_id"):
        p = await db.properties.find_one(prop_query(doc["property_id"])) or {}
        prop_txt = f"Property being listed: {p.get('title', '')}, {p.get('location', '')}."
    prompt = (
        f"The host uploaded this as: {DOC_TYPES.get(doc['doc_type'], doc['doc_type'])}.\n"
        f"Host account name: {host.get('name', '')}. {prop_txt}\n"
        "Check: is it really that kind of document, is it readable, does the name match the host "
        "(allow initials, spelling and business-name differences, and mark needs_review when unsure), "
        "is it expired, any sign of editing or a screenshot of a screen. "
        "Privacy: never output a full ID number; id_last4 = only the last 4 characters. "
        "verdict: verified only when it clearly is the right, valid, readable document and the name matches; "
        "rejected when it is clearly the wrong document, unreadable or fake; otherwise needs_review. "
        "message_for_host: one short friendly sentence telling the host the result or what to re-upload."
    )
    result = await ai_helper.ask_json(
        "You verify identity and property documents for GoBnB, an Indian stays marketplace. Be careful and fair.",
        [block, {"type": "text", "text": prompt}], VERIFY_SCHEMA, max_tokens=2000, effort="medium")
    if not result:
        await db.host_documents.update_one({"id": doc_id}, {"$set": {
            "status": "needs_review", "check_note": "Automatic check could not run. Our team will review it."}})
        return
    status = result["verdict"]
    if status == "verified" and result.get("confidence", 0) < 0.75:
        status = "needs_review"
    await db.host_documents.update_one({"id": doc_id}, {"$set": {
        "status": status, "ai": result, "checked_at": now_utc().isoformat(), "check_note": result.get("message_for_host")}})
    await _refresh_host_verified(doc["host_id"])
    titles = {"verified": "Document verified", "rejected": "Please upload the document again", "needs_review": "Document under review"}
    await notify(doc["host_id"], "document", titles[status], result.get("message_for_host", ""), "/host/dashboard?tab=verification", email=status != "needs_review")


async def _refresh_host_verified(host_id: str):
    ok = await db.host_documents.find_one({"host_id": host_id, "doc_type": "id_proof", "status": "verified"})
    await db.users.update_one({"_id": oid(host_id)}, {"$set": {"host_verified": bool(ok)}})


@router.post("/host/documents")
async def upload_document(file: UploadFile = File(...), doc_type: str = Form(...), property_id: Optional[str] = Form(None),
                          current_user: User = Depends(get_current_user)):
    if doc_type not in DOC_TYPES:
        raise HTTPException(status_code=400, detail="Unknown document type")
    ctype = (file.content_type or "").lower()
    if ctype not in DOC_TYPES_ALLOWED:
        raise HTTPException(status_code=400, detail="Upload a photo (JPG, PNG) or a PDF")
    raw = await file.read(DOC_MAX + 1)
    if len(raw) > DOC_MAX:
        raise HTTPException(status_code=400, detail="File is larger than 10 MB")
    if ctype == "application/pdf":
        if not raw.startswith(b"%PDF"):
            raise HTTPException(status_code=400, detail="This PDF file looks damaged")
        data = raw
    else:
        data, ctype = await asyncio.to_thread(_process_image, raw)
    fid = await docs_bucket.upload_from_stream(file.filename or "document", data, metadata={
        "content_type": ctype, "owner_id": str(current_user.id), "created_at": now_utc().isoformat()})
    doc = {"id": str(uuid.uuid4()), "host_id": str(current_user.id), "host_name": current_user.name,
           "doc_type": doc_type, "property_id": property_id or None, "file_id": str(fid), "filename": file.filename,
           "content_type": ctype, "status": "checking", "ai": None, "created_at": now_utc().isoformat()}
    # A new upload replaces the older one of the same type
    await db.host_documents.update_many({"host_id": str(current_user.id), "doc_type": doc_type, "replaced": {"$ne": True}},
                                        {"$set": {"replaced": True}})
    await db.host_documents.insert_one(dict(doc))
    asyncio.create_task(_verify_document(doc["id"]))
    doc.pop("_id", None)
    return doc


@router.get("/host/documents")
async def my_documents(current_user: User = Depends(get_current_user)):
    rows = await db.host_documents.find({"host_id": str(current_user.id), "replaced": {"$ne": True}}, {"_id": 0}) \
        .sort("created_at", -1).to_list(50)
    for r in rows:
        if r.get("ai"):
            r["ai"] = {k: r["ai"].get(k) for k in ("verdict", "message_for_host", "reasons")}
    return {"items": rows, "types": DOC_TYPES, "verified": any(r["doc_type"] == "id_proof" and r["status"] == "verified" for r in rows)}


@router.get("/documents/{doc_id}/file")
async def document_file(doc_id: str, current_user: User = Depends(get_current_user)):
    doc = await db.host_documents.find_one({"id": doc_id})
    if not doc or (doc["host_id"] != str(current_user.id) and not has_perm(current_user, "host_verification")):
        raise HTTPException(status_code=404, detail="Not found")
    stream = await docs_bucket.open_download_stream(ObjectId(doc["file_id"]))
    return Response(await stream.read(), media_type=doc["content_type"], headers={"Cache-Control": "private, no-store"})


@router.get("/admin/documents")
async def admin_documents(status: str = "all", current_user: User = Depends(get_current_user)):
    if not has_perm(current_user, "host_verification"):
        raise HTTPException(status_code=403, detail="Admin access required")
    q: dict = {"replaced": {"$ne": True}}
    if status != "all":
        q["status"] = status
    rows = await db.host_documents.find(q, {"_id": 0}).sort("created_at", -1).to_list(500)
    counts = {}
    async for r in db.host_documents.find({"replaced": {"$ne": True}}, {"status": 1}):
        counts[r["status"]] = counts.get(r["status"], 0) + 1
    return {"items": rows, "counts": counts, "ai_enabled": await ai_helper.ai_enabled(), "types": DOC_TYPES}


class DecisionIn(BaseModel):
    status: str = Field(pattern="^(verified|rejected|needs_review)$")
    note: Optional[str] = Field(default=None, max_length=500)


@router.post("/admin/documents/{doc_id}/decision")
async def admin_document_decision(doc_id: str, data: DecisionIn, current_user: User = Depends(get_current_user)):
    if not has_perm(current_user, "host_verification"):
        raise HTTPException(status_code=403, detail="Admin access required")
    doc = await db.host_documents.find_one({"id": doc_id})
    if not doc:
        raise HTTPException(status_code=404, detail="Not found")
    await db.host_documents.update_one({"id": doc_id}, {"$set": {
        "status": data.status, "admin_note": data.note, "decided_by": current_user.name, "decided_at": now_utc().isoformat()}})
    await _refresh_host_verified(doc["host_id"])
    msg = data.note or ("Your document is verified. Thank you!" if data.status == "verified" else "Please upload a clear, valid copy.")
    await notify(doc["host_id"], "document", "Document verified" if data.status == "verified" else "Document update", msg,
                 "/host/dashboard?tab=verification")
    return {"ok": True}


@router.post("/admin/documents/{doc_id}/reverify")
async def admin_document_reverify(doc_id: str, current_user: User = Depends(get_current_user)):
    if not has_perm(current_user, "host_verification"):
        raise HTTPException(status_code=403, detail="Admin access required")
    await db.host_documents.update_one({"id": doc_id}, {"$set": {"status": "checking"}})
    asyncio.create_task(_verify_document(doc_id))
    return {"ok": True}


# ------------------------------------------------------------ admin: AI settings

class AiSettingsIn(BaseModel):
    api_key: Optional[str] = None   # empty = keep
    enabled: Optional[bool] = None
    support_bot: Optional[bool] = None
    clear_key: bool = False


async def _ai_view() -> dict:
    row = await db.settings.find_one({"_id": "ai"}) or {}
    key = _decrypt(row.get("api_key", "")) if row.get("api_key") else ""
    import os
    env = bool(os.environ.get("ANTHROPIC_API_KEY"))
    return {"api_key_masked": _mask(key), "has_key": bool(key) or env, "from_env": env and not key,
            "enabled": row.get("enabled", True), "support_bot": row.get("support_bot", True), "model": ai_helper.MODEL}


@router.get("/admin/settings/ai")
async def get_ai_settings(current_user: User = Depends(get_current_user)):
    _require_super(current_user)
    return await _ai_view()


@router.put("/admin/settings/ai")
async def save_ai_settings(data: AiSettingsIn, current_user: User = Depends(get_current_user)):
    _require_super(current_user)
    upd: dict = {"updated_at": now_utc().isoformat()}
    if data.clear_key:
        upd["api_key"] = ""
    elif data.api_key and data.api_key.strip():
        k = data.api_key.strip()
        if not k.startswith("sk-ant-"):
            raise HTTPException(status_code=400, detail="An Anthropic API key starts with sk-ant-")
        upd["api_key"] = _encrypt(k)
    for f in ("enabled", "support_bot"):
        if getattr(data, f) is not None:
            upd[f] = getattr(data, f)
    await db.settings.update_one({"_id": "ai"}, {"$set": upd}, upsert=True)
    return await _ai_view()


@router.post("/admin/settings/ai/test")
async def test_ai_settings(current_user: User = Depends(get_current_user)):
    _require_super(current_user)
    key = await ai_helper.get_ai_key()
    if not key:
        return {"ok": False, "message": "No API key saved yet (or AI is switched off)"}
    return await ai_helper.test_key(key)


async def start_host_jobs():
    asyncio.create_task(_auto_sync_loop())
    try:
        await db.host_documents.create_index([("host_id", 1), ("doc_type", 1)])
        await db.host_documents.create_index("status")
    except Exception:
        pass
