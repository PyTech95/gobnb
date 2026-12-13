"""
Change the dates of a booking without cancelling (Booking.com / MakeMyTrip "modify booking").

- Not paid yet: the guest picks new dates and the booking is re-priced at once (coupon/GoCoins are
  removed so they can be applied again at checkout).
- Paid: the guest sends a request; the host accepts or declines. Only same-price or cheaper dates can be
  requested (a dearer stay needs a new booking); if cheaper, the difference is refunded automatically.
"""
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from server import (User, db, get_current_user, prop_query, _to_utc, _has_date_conflict,
                    nightly_prices, stay_discount_percent)
from features import find_booking, booking_key, money, notify, price_breakdown, get_pay_settings, refund_booking

router = APIRouter(prefix="/api")
OPEN_STATUSES = ("pending", "confirmed")


class DatesIn(BaseModel):
    check_in: datetime
    check_out: datetime


class RespondIn(BaseModel):
    approve: bool


def _aware(d: datetime) -> datetime:
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)


async def _quote(booking: dict, ci: datetime, co: datetime) -> dict:
    ci, co = _aware(ci), _aware(co)
    nights = (co.date() - ci.date()).days
    if nights < 1:
        raise HTTPException(status_code=400, detail="Minimum 1 night stay")
    if ci.date() < datetime.now(timezone.utc).date():
        raise HTTPException(status_code=400, detail="Check-in date cannot be in the past")
    prop = await db.properties.find_one(prop_query(str(booking.get("property_id"))))
    if not prop:
        raise HTTPException(status_code=404, detail="Property not found")
    if await _has_date_conflict(str(prop["_id"]), ci, co, exclude_id=booking["_id"]):
        raise HTTPException(status_code=409, detail="These dates are not available. Please choose different dates.")
    ps = await get_pay_settings()
    per_night = await nightly_prices(prop, ci.date(), nights)
    nights_total = sum(per_night)
    disc_pct = stay_discount_percent(prop, nights)
    disc_amount = round(nights_total * disc_pct / 100, 2)
    bd = price_breakdown(nights_total - disc_amount, 1, ps.fee_pct, ps.commission_pct)
    offers = float(booking.get("coupon_discount") or 0) + int(booking.get("coins_used") or 0)
    guest_total = money(max(1, bd["total_price"] - offers)) if booking.get("payment_status") == "paid" else bd["total_price"]
    current = float(booking.get("total_price") or 0)
    return {
        "check_in": ci, "check_out": co, "nights": nights,
        "breakdown": {**bd, "nights_total": round(nights_total, 2), "discount_percent": disc_pct, "discount_amount": disc_amount},
        "new_total": guest_total, "current_total": current, "difference": money(guest_total - current),
    }


def _public(q: dict) -> dict:
    return {"check_in": q["check_in"].isoformat(), "check_out": q["check_out"].isoformat(), "nights": q["nights"],
            "new_total": q["new_total"], "current_total": q["current_total"], "difference": q["difference"]}


async def _own_open(booking_id: str, user: User) -> dict:
    b = await find_booking(booking_id)
    if not b or b.get("guest_id") != str(user.id):
        raise HTTPException(status_code=404, detail="Booking not found")
    if b.get("status") not in OPEN_STATUSES:
        raise HTTPException(status_code=400, detail="Only upcoming bookings can be changed")
    start = _to_utc(b.get("check_in"))
    if start and start.date() <= datetime.now(timezone.utc).date():
        raise HTTPException(status_code=400, detail="Dates can't be changed on or after the check-in day")
    return b


async def _apply(b: dict, q: dict, extra: Optional[dict] = None):
    upd = {"check_in": q["check_in"], "check_out": q["check_out"], "nights": q["nights"], **q["breakdown"], **(extra or {})}
    if b.get("payment_status") == "paid":
        upd["total_price"] = q["new_total"]
    else:  # unpaid: offers are applied again at checkout
        upd.update(coupon_code=None, coupon_title=None, coupon_discount=0.0, coins_used=0, price_before_offers=None)
    await db.bookings.update_one(booking_key(b), {"$set": upd})


@router.get("/bookings/{booking_id}/change-dates/quote")
async def quote_change(booking_id: str, check_in: datetime, check_out: datetime, current_user: User = Depends(get_current_user)):
    b = await _own_open(booking_id, current_user)
    q = await _quote(b, check_in, check_out)
    paid = b.get("payment_status") == "paid"
    allowed = not paid or (q["difference"] <= 1 and b.get("payment_plan") != "part" and b.get("booking_type") != "day_use")
    return {**_public(q), "paid": paid, "needs_host": paid, "allowed": allowed,
            "message": None if allowed else f"These dates cost ₹{int(q['difference']):,} more. Cancel and book again, or ask the host in chat."}


@router.post("/bookings/{booking_id}/change-dates")
async def change_dates(booking_id: str, data: DatesIn, current_user: User = Depends(get_current_user)):
    b = await _own_open(booking_id, current_user)
    q = await _quote(b, data.check_in, data.check_out)
    if b.get("payment_status") != "paid":
        await _apply(b, q)
        return {"applied": True, **_public(q)}
    if b.get("payment_plan") == "part" or b.get("booking_type") == "day_use":
        raise HTTPException(status_code=400, detail="Please message your host to change this booking.")
    if q["difference"] > 1:
        raise HTTPException(status_code=400, detail=f"These dates cost ₹{int(q['difference']):,} more. Cancel and book again, or ask the host in chat.")
    req = {**_public(q), "status": "pending", "requested_at": datetime.now(timezone.utc).isoformat()}
    await db.bookings.update_one(booking_key(b), {"$set": {"date_change": req}})
    fmt = lambda s: datetime.fromisoformat(s).strftime("%d %b")  # noqa: E731
    await notify(b.get("host_id"), "date_change", f"{current_user.name} asked to change dates",
                 f"New dates {fmt(req['check_in'])} – {fmt(req['check_out'])}. Accept or decline in Reservations.",
                 "/host/dashboard?tab=bookings")
    return {"applied": False, "request": req}


@router.delete("/bookings/{booking_id}/change-dates")
async def withdraw_change(booking_id: str, current_user: User = Depends(get_current_user)):
    b = await _own_open(booking_id, current_user)
    await db.bookings.update_one(booking_key(b), {"$set": {"date_change.status": "withdrawn"}})
    return {"ok": True}


@router.post("/bookings/{booking_id}/change-dates/respond")
async def respond_change(booking_id: str, data: RespondIn, current_user: User = Depends(get_current_user)):
    b = await find_booking(booking_id)
    if not b or (b.get("host_id") != str(current_user.id) and current_user.role != "super_admin"):
        raise HTTPException(status_code=404, detail="Booking not found")
    req = b.get("date_change") or {}
    if req.get("status") != "pending":
        raise HTTPException(status_code=400, detail="There is no open date change request")
    if not data.approve:
        await db.bookings.update_one(booking_key(b), {"$set": {"date_change.status": "declined"}})
        await notify(b.get("guest_id"), "date_change", "Date change declined",
                     "The host couldn't change your dates. Your booking stays as it was.", "/dashboard")
        return {"ok": True, "status": "declined"}
    q = await _quote(b, datetime.fromisoformat(req["check_in"]), datetime.fromisoformat(req["check_out"]))
    if q["difference"] > 1:
        raise HTTPException(status_code=400, detail="The price for these dates went up, so they can't be swapped. Ask the guest to book again.")
    refund = None
    if q["difference"] < -1:
        refund = await refund_booking(b, -q["difference"], "Cheaper dates after a date change", str(current_user.id))
    # A refund marks the booking "partially_refunded"; it is still a paid, active stay.
    await _apply(b, q, {"date_change.status": "approved", "date_change.approved_at": datetime.now(timezone.utc).isoformat(),
                        "payment_status": "paid"})
    await notify(b.get("guest_id"), "date_change", "New dates confirmed ✅",
                 f"Your stay is now {q['check_in'].strftime('%d %b')} – {q['check_out'].strftime('%d %b')}"
                 + (f". ₹{int(-q['difference']):,} is being refunded." if refund else "."), "/dashboard", email=True)
    return {"ok": True, "status": "approved", "refund": (refund or {}).get("status")}
