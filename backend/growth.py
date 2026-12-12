"""
Growth features (kept in their own module so they do not touch booking/payment code):
- Booking invoice / receipt with a GST breakdown of GoBnB's service fee (guest, host, admin).
- Admin > System Settings > Invoice details (company name, GSTIN, address, GST % on the fee).
- SEO: destination list for city pages (/stays/<city>) and a sitemap.xml for Google.
"""
import re
from datetime import datetime, timezone
from typing import Optional
from xml.sax.saxutils import escape

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel, Field

from server import User, has_perm, db, get_current_user, oid
from features import PUBLIC_WEB_URL, find_booking, money

router = APIRouter(prefix="/api")

ADMIN_ROLES = ("super_admin", "admin")

# ------------------------------------------------------------------ destinations

# Well-known destinations: when a listing's address names one of these, it is the city page.
KNOWN_PLACES = [
    "Goa", "Jaipur", "Udaipur", "Jodhpur", "Jaisalmer", "Manali", "Shimla", "Kasol", "Dharamshala", "McLeod Ganj",
    "Rishikesh", "Mussoorie", "Nainital", "Dehradun", "Coorg", "Ooty", "Kodaikanal", "Munnar", "Alappuzha", "Alleppey",
    "Wayanad", "Kochi", "Varkala", "Pondicherry", "Puducherry", "Mumbai", "Lonavala", "Pune", "Mahabaleshwar",
    "Alibaug", "Delhi", "New Delhi", "Gurgaon", "Gurugram", "Noida", "Agra", "Varanasi", "Bengaluru", "Bangalore",
    "Mysuru", "Mysore", "Chikmagalur", "Hampi", "Gokarna", "Hyderabad", "Chennai", "Kolkata", "Darjeeling", "Gangtok",
    "Shillong", "Leh", "Srinagar", "Gulmarg", "Amritsar", "Chandigarh", "Ahmedabad", "Kutch", "Mount Abu", "Pushkar",
    "Andaman", "Havelock", "Lakshadweep", "Auli", "Kasauli", "Spiti", "Tirthan", "Bir", "Ujjain", "Indore", "Bhopal",
]
_KNOWN = {p.lower(): p for p in KNOWN_PLACES}
_ALIASES = {"bangalore": "Bengaluru", "alleppey": "Alappuzha", "gurgaon": "Gurugram", "mysore": "Mysuru",
            "pondicherry": "Puducherry", "new delhi": "Delhi"}


def slugify(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", (name or "").lower()).strip("-")


def city_of(location: str) -> Optional[str]:
    """'Johari Bazaar, Jaipur, Rajasthan, India - 302003' -> 'Jaipur'."""
    if not location:
        return None
    text = re.sub(r"\s*-\s*\d{6}\s*$", "", location.strip())
    parts = [p.strip() for p in text.split(",") if p.strip() and p.strip().lower() != "india"]
    parts = [re.sub(r"\s*\d{6}$", "", p).strip() for p in parts]
    parts = [p for p in parts if p]
    if not parts:
        return None
    for p in reversed(parts):  # prefer a well-known destination anywhere in the address
        key = p.lower()
        if key in _KNOWN:
            return _ALIASES.get(key, _KNOWN[key])
    if len(parts) >= 3:
        return parts[-2].title()
    return parts[-1].title() if len(parts) == 1 else parts[0].title()


async def _destinations():
    counts: dict = {}
    async for p in db.properties.find({"is_approved": True}, {"location": 1, "images": 1, "price_per_night": 1}):
        city = city_of(p.get("location", ""))
        if not city:
            continue
        d = counts.setdefault(city, {"name": city, "slug": slugify(city), "count": 0, "min_price": None, "image": None})
        d["count"] += 1
        price = p.get("price_per_night")
        if price and (d["min_price"] is None or price < d["min_price"]):
            d["min_price"] = price
        if not d["image"] and p.get("images"):
            d["image"] = p["images"][0]
    return sorted(counts.values(), key=lambda d: (-d["count"], d["name"]))


@router.get("/seo/destinations")
async def list_destinations():
    """Cities that have live listings, most listings first (for city pages and links)."""
    return await _destinations()


@router.get("/seo/destinations/{slug}")
async def get_destination(slug: str):
    """The city name a /stays/<slug> page searches for (also works for cities with no listings yet)."""
    for d in await _destinations():
        if d["slug"] == slug:
            return d
    name = slug.replace("-", " ").title()
    key = name.lower()
    if key in _KNOWN:
        name = _ALIASES.get(key, _KNOWN[key])
    return {"name": name, "slug": slugify(name), "count": 0, "min_price": None, "image": None}


@router.get("/sitemap.xml")
async def sitemap():
    base = PUBLIC_WEB_URL.rstrip("/")
    today = datetime.now(timezone.utc).date().isoformat()
    urls = [(f"{base}/", "daily", "1.0"), (f"{base}/host-your-home", "weekly", "0.8")]
    for d in await _destinations():
        urls.append((f"{base}/stays/{d['slug']}", "daily", "0.9"))
    async for p in db.properties.find({"is_approved": True}, {"_id": 1}):
        urls.append((f"{base}/properties/{p['_id']}", "weekly", "0.7"))
    urls += [(f"{base}/terms", "yearly", "0.2"), (f"{base}/privacy", "yearly", "0.2")]
    body = "".join(
        f"<url><loc>{escape(u)}</loc><lastmod>{today}</lastmod><changefreq>{f}</changefreq><priority>{pr}</priority></url>"
        for u, f, pr in urls
    )
    xml = f'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{body}</urlset>'
    return Response(content=xml, media_type="application/xml", headers={"Cache-Control": "public, max-age=3600"})


# ------------------------------------------------------------------ invoice settings

class InvoiceSettings(BaseModel):
    company_name: str = Field("GoBnB", max_length=120)
    gstin: str = Field("", max_length=20)
    address: str = Field("", max_length=300)
    state: str = Field("", max_length=60)
    email: str = Field("", max_length=120)
    fee_gst_percent: float = Field(18, ge=0, le=28)   # GST included in the guest service fee
    footer_note: str = Field("", max_length=300)


async def _invoice_settings() -> InvoiceSettings:
    row = await db.settings.find_one({"_id": "invoice"}) or {}
    row.pop("_id", None)
    return InvoiceSettings(**{k: v for k, v in row.items() if k in InvoiceSettings.model_fields})


def _require_admin(u: User):
    if u.role != "super_admin":  # settings stay with the super admin
        raise HTTPException(status_code=403, detail="Admins only")


@router.get("/admin/settings/invoice")
async def get_invoice_settings(current_user: User = Depends(get_current_user)):
    _require_admin(current_user)
    return (await _invoice_settings()).model_dump()


@router.put("/admin/settings/invoice")
async def put_invoice_settings(data: InvoiceSettings, current_user: User = Depends(get_current_user)):
    _require_admin(current_user)
    upd = data.model_dump()
    upd["gstin"] = upd["gstin"].strip().upper()
    if upd["gstin"] and not re.fullmatch(r"\d{2}[A-Z]{5}\d{4}[A-Z][A-Z0-9]Z[A-Z0-9]", upd["gstin"]):
        raise HTTPException(status_code=400, detail="GSTIN should look like 22AAAAA0000A1Z5 (15 characters).")
    await db.settings.update_one({"_id": "invoice"}, {"$set": upd}, upsert=True)
    return upd


# ------------------------------------------------------------------ invoice

def _date(v) -> str:
    if isinstance(v, datetime):
        return v.date().isoformat()
    return str(v or "")[:10]


def invoice_number(booking: dict) -> str:
    created = booking.get("paid_at") or booking.get("created_at")
    if isinstance(created, str):
        try:
            created = datetime.fromisoformat(created.replace("Z", "+00:00"))
        except ValueError:
            created = None
    ym = created.strftime("%Y%m") if isinstance(created, datetime) else "000000"
    return f"GBN-{ym}-{str(booking['_id'])[-6:].upper()}"


@router.get("/bookings/{booking_id}/invoice")
async def booking_invoice(booking_id: str, current_user: User = Depends(get_current_user)):
    booking = await find_booking(booking_id)
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")
    uid = str(current_user.id)
    if uid not in (booking.get("guest_id"), booking.get("host_id")) and not (has_perm(current_user, "bookings") or has_perm(current_user, "payouts")):
        raise HTTPException(status_code=403, detail="Not your booking")
    if booking.get("payment_status") in (None, "", "unpaid"):
        raise HTTPException(status_code=400, detail="The invoice is ready once the booking is paid.")

    prop = await db.properties.find_one({"$or": [{"_id": oid(booking.get("property_id"))}, {"id": booking.get("property_id")}]}) or {}
    guest = await db.users.find_one({"_id": oid(booking.get("guest_id"))}) or {}
    host = await db.users.find_one({"_id": oid(booking.get("host_id"))}) or {}
    s = await _invoice_settings()

    nights = booking.get("nights") or 1
    subtotal = money(booking.get("subtotal") if booking.get("subtotal") is not None else booking.get("total_price"))
    fee = money(booking.get("service_fee") or 0)
    total = money(booking.get("total_price") or subtotal + fee)
    # The service fee shown to guests already includes GST; split it out for the invoice.
    fee_gst = money(fee * s.fee_gst_percent / (100 + s.fee_gst_percent)) if s.fee_gst_percent else 0.0
    fee_base = money(fee - fee_gst)
    half = money(fee_gst / 2)
    refund = money(booking.get("refund_amount") or 0)
    discount = money(booking.get("discount_amount") or 0) if booking.get("nights_total") else 0.0

    return {
        "invoice_number": invoice_number(booking),
        "invoice_date": _date(booking.get("paid_at") or booking.get("created_at")),
        "booking_id": str(booking["_id"]),
        "status": booking.get("status"),
        "payment_status": booking.get("payment_status"),
        "payment_method": booking.get("payment_method") or booking.get("payment_provider"),
        "payment_id": booking.get("razorpay_payment_id") or booking.get("payment_id"),
        "issuer": s.model_dump(),
        "guest": {"name": guest.get("name"), "email": guest.get("email"), "phone": guest.get("phone")},
        "host": {"name": host.get("name")},
        "property": {"id": str(prop.get("_id", "")), "title": prop.get("title"), "location": prop.get("location"),
                     "type": prop.get("property_type")},
        "check_in": _date(booking.get("check_in")),
        "check_out": _date(booking.get("check_out")),
        "nights": nights,
        "guests": booking.get("guests") or 1,
        "lines": [
            {"label": f"Stay: {nights} night{'s' if nights != 1 else ''} (collected on behalf of the host)",
             "amount": money(booking.get("nights_total")) if discount else subtotal, "kind": "stay"},
            *([{"label": f"Long-stay discount ({booking.get('discount_percent') or 0:g}%)",
                "amount": -discount, "kind": "discount"}] if discount else []),
            {"label": "GoBnB service fee", "amount": fee_base, "kind": "fee"},
            *([{"label": f"CGST {s.fee_gst_percent / 2:g}% on service fee", "amount": half, "kind": "tax"},
               {"label": f"SGST {s.fee_gst_percent / 2:g}% on service fee", "amount": money(fee_gst - half), "kind": "tax"}]
              if fee_gst else []),
            *([{"label": f"Coupon {booking.get('coupon_code')}", "amount": -money(booking.get("coupon_discount") or 0),
                "kind": "discount"}] if booking.get("coupon_discount") else []),
            *([{"label": "GoCoins used (GoBnB Rewards)", "amount": -money(booking.get("coins_used") or 0),
                "kind": "discount"}] if booking.get("coins_used") else []),
        ],
        "total": total,
        "refund_amount": refund,
        "net_paid": money(total - refund),
        "sac_code": "998552",  # SAC for online booking / facilitation services
    }
