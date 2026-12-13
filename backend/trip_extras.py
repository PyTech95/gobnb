"""
Trip extras:
* Trip reminders: the day before check-in the guest gets "Your trip is tomorrow"
  (arrival guide, host contact) and the host gets "Guest arriving tomorrow";
  on check-out morning the guest gets a check-out reminder. They go out as
  in-app notification + push + email through features.notify.
* Similar stays: GET /api/properties/{id}/similar for the listing page.
"""
import asyncio
import logging
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException

from server import User, db, get_current_user, oid, prop_query

router = APIRouter(prefix="/api")
log = logging.getLogger("trip_extras")
IST = timezone(timedelta(hours=5, minutes=30))
LIVE = ["confirmed", "paid", "checked_in"]


def _day(v) -> str:
    return str(v or "")[:10]


async def send_trip_reminders(now: datetime = None) -> dict:
    """One pass. Safe to run often: each reminder is sent once per booking."""
    from features import notify
    now = (now or datetime.now(timezone.utc)).astimezone(IST)
    today, tomorrow = now.date().isoformat(), (now.date() + timedelta(days=1)).isoformat()
    sent = {"checkin": 0, "host": 0, "checkout": 0}
    if now.hour < 8 or now.hour >= 22:  # no pings at night (IST)
        return sent
    # day before check-in (and same-day morning for day-use / last-minute bookings)
    async for b in db.bookings.find({"status": {"$in": LIVE}, "reminders.checkin": {"$exists": False}}):
        ci = _day(b.get("check_in"))
        day_use = b.get("booking_type") == "day_use"
        if not (ci == tomorrow or (ci == today and (day_use or now.hour < 12))):
            continue
        p = await db.properties.find_one(prop_query(str(b.get("property_id")))) or {}
        title = p.get("title", "your stay")
        when = "today" if ci == today else "tomorrow"
        if day_use:
            hours = (b.get("day_use_hours") or p.get("day_use_hours") or "11:00-17:00").replace("-", " to ")
            body = f"Your day use at {title} is {when}, {hours}. Address, directions and host contact are in your trip."
        else:
            body = (f"Check-in {when} after {p.get('check_in_time') or '14:00'}. "
                    "Your arrival guide (address, directions, WiFi) and host contact are in your trip.")
        if b.get("payment_plan") == "part" and (b.get("balance_due") or 0) > 0:
            body += f" Please keep ₹{int(b['balance_due']):,} ready to pay at the property."
        await notify(b.get("guest_id"), "checkin_reminder", f"Your trip to {title} is {when}! 🧳", body,
                     "/dashboard?view=trips", email=True)
        sent["checkin"] += 1
        guest = await db.users.find_one({"_id": oid(b.get("guest_id"))}) or {}
        host_id = b.get("host_id") or p.get("host_id")
        if host_id:
            g = b.get("guests") or 1
            await notify(host_id, "checkin_reminder", f"{guest.get('name', 'Your guest')} arrives {when}",
                         f"{title}: {g} guest{'s' if g != 1 else ''}"
                         + (f", collect ₹{int(b['balance_due']):,} at check-in" if b.get("payment_plan") == "part" and b.get("balance_due") else "")
                         + ". Share any arrival tips in chat.", "/host/dashboard?tab=bookings", email=False)
            sent["host"] += 1
        await db.bookings.update_one({"_id": b["_id"]}, {"$set": {"reminders.checkin": now.isoformat()}})
    # check-out morning
    async for b in db.bookings.find({"status": {"$in": LIVE}, "reminders.checkout": {"$exists": False},
                                     "booking_type": {"$ne": "day_use"}}):
        if _day(b.get("check_out")) != today or now.hour < 7:
            continue
        p = await db.properties.find_one(prop_query(str(b.get("property_id")))) or {}
        await notify(b.get("guest_id"), "checkin_reminder", "Check-out today",
                     f"Please check out of {p.get('title', 'your stay')} by {p.get('check_out_time') or '11:00'}. "
                     "Safe travels, and thank you for staying with GoBnB!", "/dashboard?view=trips", email=False)
        await db.bookings.update_one({"_id": b["_id"]}, {"$set": {"reminders.checkout": now.isoformat()}})
        sent["checkout"] += 1
    return sent


async def _reminder_loop():
    await asyncio.sleep(120)
    while True:
        try:
            await send_trip_reminders()
        except Exception as e:
            log.warning(f"trip reminders failed: {e}")
        await asyncio.sleep(1800)


def start_trip_jobs():
    asyncio.create_task(_reminder_loop())


@router.get("/properties/{property_id}/similar")
async def similar_stays(property_id: str, limit: int = 8):
    from features import search_properties
    p = await db.properties.find_one(prop_query(property_id))
    if not p:
        return []
    pid = str(p["_id"])
    from discovery import _parts, _place_for
    parts = _parts(p.get("location") or "")
    place = _place_for(parts) or {}
    city = (p.get("city") or (place.get("name") if place.get("kind") != "state" else "")
            or (parts[-2] if len(parts) >= 2 else (parts[0] if parts else ""))).strip()
    state = p.get("state") or place.get("state") or (parts[-1] if len(parts) >= 2 else "")
    price = float(p.get("price_per_night") or 0)
    rows = await search_properties(location=city, sort="rating", skip=0, limit=40, response=None) if city else []
    if len([r for r in rows if r.get("id") != pid]) < 3 and state and state != city:
        rows += await search_properties(location=state, sort="rating", skip=0, limit=40, response=None)
    seen, out = {pid, p.get("id")}, []
    for r in rows:
        if r.get("id") in seen:
            continue
        seen.add(r.get("id"))
        rp = float(r.get("price_per_night") or 0)
        score = (r.get("rating_avg") or 4.0) - (abs(rp - price) / price if price else 0) \
            + (0.3 if r.get("property_type") == p.get("property_type") else 0)
        out.append((score, r))
    out.sort(key=lambda x: -x[0])
    return [r for _, r in out[:max(1, min(limit, 12))]]


@router.post("/admin/jobs/trip-reminders")
async def run_trip_reminders_now(at: str = "", current_user: User = Depends(get_current_user)):
    """Super Admin: send due trip reminders now (normally every 30 minutes). `at` (ISO time) is for testing."""
    if current_user.role != "super_admin":
        raise HTTPException(status_code=403, detail="Super Admin access required")
    when = None
    if at:
        try:
            when = datetime.fromisoformat(at)
            when = when if when.tzinfo else when.replace(tzinfo=timezone.utc)
        except ValueError:
            raise HTTPException(status_code=400, detail="at must be an ISO date-time")
    return await send_trip_reminders(when)
