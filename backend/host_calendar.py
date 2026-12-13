"""Host calendar: one clear view of every night of a listing.

Each night is free, booked, a booking request, blocked by the host, or booked on
another site (iCal). Hosts can block/open nights and set a price for chosen
nights. The same nightly prices are used for the guest calendar and for the
booking total, so what a guest sees is what they pay.
"""
import uuid
from datetime import date, datetime, timedelta, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from server import db, oid  # noqa: E402  (server is fully loaded when this is imported)
from ai_pricing import ai_prices, is_on as ai_is_on  # noqa: E402

router = APIRouter(prefix="/api")

ACTIVE = ["pending", "confirmed"]


def _d(value) -> Optional[date]:
    if value is None:
        return None
    if isinstance(value, datetime):
        if value.tzinfo is not None:
            value = value.astimezone(timezone.utc)
        return value.date()
    if isinstance(value, date):
        return value
    try:
        return date.fromisoformat(str(value)[:10])
    except ValueError:
        return None


def _is_weekend(d: date) -> bool:
    return d.weekday() in (4, 5)  # Friday and Saturday nights


def base_price_for(prop: dict, d: date) -> float:
    wk = prop.get("weekend_price")
    if wk and _is_weekend(d):
        return float(wk)
    return float(prop.get("price_per_night") or 0)


def _ids(prop: dict) -> List[str]:
    pid = str(prop.get("_id") or prop.get("id") or "")
    return [x for x in {pid, str(prop.get("id") or pid)} if x]


async def price_overrides(prop: dict, start: date, end: date) -> dict:
    out = {}
    async for row in db.price_overrides.find({"property_id": {"$in": _ids(prop)},
                                              "date": {"$gte": start.isoformat(), "$lt": end.isoformat()}}):
        out[row["date"]] = float(row["price"])
    return out


def stay_discount_percent(prop: dict, nights: int) -> float:
    """Host's long-stay discount: monthly for 28+ nights, weekly for 7+ nights."""
    def pct(key):
        try:
            return max(0.0, min(90.0, float(prop.get(key) or 0)))
        except (TypeError, ValueError):
            return 0.0
    if nights >= 28 and pct("monthly_discount"):
        return pct("monthly_discount")
    if nights >= 7:
        return pct("weekly_discount")
    return 0.0


async def nightly_prices(prop: dict, check_in: date, nights: int) -> List[float]:
    """Price of each night of a stay: host's price for that date, else weekend price, else base."""
    end = check_in + timedelta(days=nights)
    custom = await price_overrides(prop, check_in, end)
    smart = {}
    if ai_is_on(prop):
        smart = await ai_prices(prop, check_in, end)
    out = []
    for i in range(nights):
        d = check_in + timedelta(days=i)
        key = d.isoformat()
        if key in custom:
            out.append(custom[key])
        elif key in smart:
            out.append(smart[key]["price"])
        else:
            out.append(base_price_for(prop, d))
    return out


def build_router(get_current_user, prop_query):
    async def own_property(property_id: str, user):
        if user.role not in ("host", "super_admin"):
            raise HTTPException(status_code=403, detail="Host access required")
        prop = await db.properties.find_one(prop_query(property_id))
        if not prop:
            raise HTTPException(status_code=404, detail="Property not found")
        if prop.get("host_id") != str(user.id) and user.role != "super_admin":
            raise HTTPException(status_code=403, detail="This is not your listing")
        return prop

    @router.get("/host/calendar/{property_id}")
    async def host_calendar(property_id: str, start: Optional[str] = None, days: int = 42,
                            current_user=Depends(get_current_user)):
        prop = await own_property(property_id, current_user)
        first = _d(start) or datetime.now(timezone.utc).date().replace(day=1)
        days = max(1, min(days, 120))
        last = first + timedelta(days=days)
        ids = _ids(prop)
        today = datetime.now(timezone.utc).date()

        nights = {}
        hold_from = datetime.now(timezone.utc) - timedelta(minutes=30)
        bookings = []
        async for b in db.bookings.find({"property_id": {"$in": ids}, "status": {"$in": ACTIVE + ["completed"]}}):
            ci, co = _d(b.get("check_in")), _d(b.get("check_out"))
            if not (ci and co) or co <= first or ci >= last:
                continue
            unpaid = b.get("payment_status") == "unpaid" and b.get("status") == "pending"
            if unpaid:
                created = b.get("created_at")
                if isinstance(created, str):
                    try:
                        created = datetime.fromisoformat(created.replace("Z", "+00:00"))
                    except ValueError:
                        created = None
                if isinstance(created, datetime) and created.tzinfo is None:
                    created = created.replace(tzinfo=timezone.utc)
                if not (created and created > hold_from):
                    continue  # abandoned checkout, dates are free again
            gid = b.get("guest_id")
            guest = await db.users.find_one({"$or": [{"id": gid}, {"_id": oid(gid)}]}, {"name": 1}) if gid else None
            info = {
                "id": str(b["_id"]), "guest_name": (guest or {}).get("name") or b.get("guest_name") or "Guest",
                "check_in": ci.isoformat(), "check_out": co.isoformat(), "nights": (co - ci).days,
                "status": b.get("status"), "payment_status": b.get("payment_status"),
                "guests": b.get("guests"), "total_price": b.get("total_price"), "host_payout": b.get("host_payout"),
            }
            bookings.append(info)
            d = ci
            while d < co:
                if first <= d < last:
                    kind = "request" if b.get("status") == "pending" else "booked"
                    nights[d.isoformat()] = {"status": kind, "booking_id": info["id"]}
                d += timedelta(days=1)

        async for bl in db.blocked_dates.find({"property_id": {"$in": ids}}):
            s, e = _d(bl.get("start_date")), _d(bl.get("end_date"))
            if not (s and e):
                continue
            manual = bl.get("source") in ("manual", "gobnb")
            d = max(s, first)
            while d < min(e, last):
                key = d.isoformat()
                if key not in nights:
                    nights[key] = {"status": "blocked" if manual else "other_site",
                                   "source": None if manual else (bl.get("source") or "other site")}
                d += timedelta(days=1)

        custom = await price_overrides(prop, first, last)
        smart = await ai_prices(prop, first, last) if ai_is_on(prop) else {}
        out = []
        d = first
        while d < last:
            key = d.isoformat()
            ai = smart.get(key) if key not in custom else None
            row = {"date": key, "status": "free", "past": d < today,
                   "price": custom.get(key, ai["price"] if ai else base_price_for(prop, d)), "custom_price": key in custom}
            if ai:
                row["ai"] = {"percent": ai["percent"], "note": ai["note"]}
            row.update(nights.get(key, {}))
            out.append(row)
            d += timedelta(days=1)
        return {
            "property": {"id": str(prop.get("id") or prop["_id"]), "title": prop.get("title"),
                         "price": prop.get("price_per_night"), "weekend_price": prop.get("weekend_price"),
                         "location": prop.get("location"),
                         "ai_pricing": bool(prop.get("ai_pricing")), "ai_min_price": prop.get("ai_min_price"),
                         "ai_max_price": prop.get("ai_max_price")},
            "today": today.isoformat(), "days": out, "bookings": bookings,
        }

    class CalendarChange(BaseModel):
        dates: List[str]
        action: str  # block | open | price | reset_price
        price: Optional[float] = None

    @router.post("/host/calendar/{property_id}")
    async def change_calendar(property_id: str, body: CalendarChange, current_user=Depends(get_current_user)):
        prop = await own_property(property_id, current_user)
        ids = _ids(prop)
        pid = str(prop["_id"])
        today = datetime.now(timezone.utc).date()
        dates = sorted({d for d in (_d(x) for x in body.dates[:400]) if d and d >= today})
        if not dates:
            raise HTTPException(status_code=400, detail="Choose today or a future date")
        changed, skipped = 0, 0

        if body.action in ("block", "open"):
            # Nights with a guest booking can't be blocked or opened here
            busy = set()
            async for b in db.bookings.find({"property_id": {"$in": ids}, "status": {"$in": ACTIVE}}):
                ci, co = _d(b.get("check_in")), _d(b.get("check_out"))
                d = ci
                while ci and co and d < co:
                    busy.add(d)
                    d += timedelta(days=1)
            for d in dates:
                if d in busy:
                    skipped += 1
                    continue
                if body.action == "block":
                    exists = await db.blocked_dates.find_one({"property_id": {"$in": ids}, "source": "manual",
                                                              "start_date": d.isoformat()})
                    if not exists:
                        await db.blocked_dates.insert_one({
                            "id": str(uuid.uuid4()), "property_id": pid, "host_id": prop.get("host_id"),
                            "source": "manual", "start_date": d.isoformat(),
                            "end_date": (d + timedelta(days=1)).isoformat(), "summary": "Blocked by host",
                            "created_at": datetime.now(timezone.utc).isoformat()})
                        changed += 1
                else:
                    # Open: remove the host's own block covering this night (split longer blocks)
                    async for bl in db.blocked_dates.find({"property_id": {"$in": ids}, "source": {"$in": ["manual", "gobnb"]}}):
                        s, e = _d(bl.get("start_date")), _d(bl.get("end_date"))
                        if not (s and e and s <= d < e):
                            continue
                        await db.blocked_dates.delete_one({"_id": bl["_id"]})
                        for a, z in ((s, d), (d + timedelta(days=1), e)):
                            if a < z:
                                await db.blocked_dates.insert_one({
                                    "id": str(uuid.uuid4()), "property_id": pid, "host_id": prop.get("host_id"),
                                    "source": "manual", "start_date": a.isoformat(), "end_date": z.isoformat(),
                                    "summary": "Blocked by host", "created_at": datetime.now(timezone.utc).isoformat()})
                        changed += 1
        elif body.action == "price":
            if not body.price or body.price < 100 or body.price > 1000000:
                raise HTTPException(status_code=400, detail="Enter a price between ₹100 and ₹10,00,000")
            for d in dates:
                await db.price_overrides.update_one(
                    {"property_id": pid, "date": d.isoformat()},
                    {"$set": {"property_id": pid, "date": d.isoformat(), "price": round(float(body.price), 2),
                              "updated_at": datetime.now(timezone.utc).isoformat()}}, upsert=True)
                changed += 1
        elif body.action == "reset_price":
            res = await db.price_overrides.delete_many({"property_id": {"$in": ids},
                                                         "date": {"$in": [d.isoformat() for d in dates]}})
            changed = res.deleted_count
        else:
            raise HTTPException(status_code=400, detail="Unknown action")
        return {"changed": changed, "skipped_booked": skipped}

    return router
