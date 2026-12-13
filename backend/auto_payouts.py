"""Automatic host payouts with Razorpay Route.

How it works
------------
* The super admin switches "Automatic payouts" on (Admin > System Settings > Payouts).
  It only runs with LIVE Razorpay keys (rzp_live_...). With test keys, demo payments or
  no keys, nothing here runs and payouts stay manual ("Mark paid" with UTR).
* A host connects once (Host > Earnings > Automatic payouts). We create a Razorpay
  Route "linked account" for them with their saved bank account (one API call), and
  Razorpay checks it. Until it is activated, that host's payouts stay manual.
* When a paid booking is confirmed (host accepts, or Instant Book), we create a Route
  transfer from the guest's payment to the host's linked account, held until the day
  after check-in. Razorpay releases it on that date and settles it to the host's bank.
* If the booking is cancelled before that, the transfer is reversed first, then the
  guest refund runs as usual.
* Anything that fails stays visible in Admin > Payouts and can still be paid by hand.
"""
import asyncio
import logging
import uuid
from datetime import datetime, timedelta, timezone
from typing import Optional

import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from server import User, _to_utc, db, get_current_user, oid  # noqa: E402

logger = logging.getLogger("auto_payouts")
router = APIRouter(prefix="/api")

RZP = "https://api.razorpay.com"
DEFAULTS = {"auto_enabled": False, "hold_days_after_checkin": 1}


def _now():
    return datetime.now(timezone.utc)


def _money(x) -> float:
    return round(float(x or 0), 2)


# ------------------------------------------------------------------ settings

async def payout_settings() -> dict:
    row = await db.settings.find_one({"_id": "payouts"}) or {}
    out = dict(DEFAULTS)
    for k in DEFAULTS:
        if row.get(k) is not None:
            out[k] = row[k]
    return out


async def route_state() -> dict:
    """enabled = admin switch, live = live Razorpay keys saved, active = both."""
    from features import get_pay_settings
    ps = await get_pay_settings()
    s = await payout_settings()
    live = ps.mode == "live"
    return {"enabled": bool(s["auto_enabled"]), "live": live, "active": bool(s["auto_enabled"]) and live,
            "hold_days_after_checkin": int(s["hold_days_after_checkin"]), "payment_mode": ps.mode}


async def _rzp(method: str, path: str, json: Optional[dict] = None, idem: Optional[str] = None) -> dict:
    """Call Razorpay with the saved keys. Raises RuntimeError with Razorpay's own message."""
    from features import get_pay_settings
    ps = await get_pay_settings()
    if not ps.live:
        raise RuntimeError("Razorpay keys are not set")
    headers = {"Idempotency-Key": idem} if idem else None
    async with httpx.AsyncClient(timeout=25, auth=(ps.key_id, ps.key_secret)) as c:
        r = await c.request(method, f"{RZP}{path}", json=json, headers=headers)
    try:
        data = r.json()
    except ValueError:
        data = {}
    if r.status_code >= 400:
        msg = ((data or {}).get("error") or {}).get("description") or f"Razorpay answered {r.status_code}"
        logger.error(f"Razorpay {method} {path} failed: {r.status_code} {str(data)[:300]}")
        raise RuntimeError(msg)
    return data


# ------------------------------------------------------------ transfers (hooks)

def _is_online_payment(b: dict) -> bool:
    pid = str(b.get("payment_id") or "")
    return b.get("payment_method") == "razorpay" and pid.startswith("pay_")


async def schedule_transfer(booking: dict) -> Optional[dict]:
    """Called when a paid booking becomes confirmed. Never raises: a failure only means
    this payout stays manual, and the reason is saved for the admin."""
    try:
        b = await db.bookings.find_one({"_id": booking["_id"]}) or booking
        if b.get("route_transfer_id") or b.get("payout_status") == "paid":
            return None
        if b.get("status") not in ("confirmed", "completed") or b.get("payment_status") not in ("paid",):
            return None
        state = await route_state()
        if not state["active"] or not _is_online_payment(b):
            return None
        host = await db.users.find_one({"_id": oid(b.get("host_id"))}, {"route_account": 1}) or {}
        acc = host.get("route_account") or {}
        if not acc.get("id") or acc.get("status") != "activated":
            await db.bookings.update_one({"_id": b["_id"]}, {"$set": {
                "payout_auto_error": "Host has not connected automatic payouts yet"}})
            return None
        from features import payout_amount
        amount = payout_amount(b)
        if amount <= 0:
            return None
        ci = _to_utc(b.get("check_in")) or _now()
        release = max(ci + timedelta(days=state["hold_days_after_checkin"]), _now() + timedelta(hours=1))
        res = await _rzp("POST", f"/v1/payments/{b['payment_id']}/transfers", idem=f"gobnb-tr-{b['_id']}", json={
            "transfers": [{
                "account": acc["id"],
                "amount": int(round(amount * 100)),
                "currency": "INR",
                "notes": {"booking_id": str(b["_id"]), "purpose": "host payout"},
                "linked_account_notes": ["booking_id"],
                "on_hold": True,
                "on_hold_until": int(release.timestamp()),
            }]
        })
        items = res.get("items") or ([res] if res.get("id") else [])
        tr = items[0] if items else {}
        if not tr.get("id"):
            raise RuntimeError("Razorpay did not return a transfer")
        await db.bookings.update_one({"_id": b["_id"]}, {"$set": {
            "route_transfer_id": tr["id"], "route_account_id": acc["id"],
            "payout_method": "route", "payout_status": "scheduled",
            "payout_amount": amount, "payout_release_at": release.isoformat(),
            "payout_scheduled_at": _now().isoformat()}, "$unset": {"payout_auto_error": ""}})
        return tr
    except Exception as e:  # never break a booking because of a payout
        logger.error(f"auto payout failed for {booking.get('_id')}: {e}")
        await db.bookings.update_one({"_id": booking["_id"]}, {"$set": {"payout_auto_error": str(e)[:200]}})
        return None


async def reverse_transfer(booking: dict, reason: str = "Booking cancelled") -> bool:
    """Take back a scheduled Route transfer (before a cancellation refund). True if reversed."""
    b = await db.bookings.find_one({"_id": booking["_id"]}) or booking
    tid = b.get("route_transfer_id")
    if not tid or b.get("payout_status") == "reversed":
        return False
    try:
        amount = int(round(_money(b.get("payout_amount")) * 100))
        rev = await _rzp("POST", f"/v1/transfers/{tid}/reversals", idem=f"gobnb-rev-{b['_id']}",
                         json={"amount": amount, "notes": {"reason": reason[:100]}} if amount else None)
        await db.bookings.update_one({"_id": b["_id"]}, {"$set": {
            "payout_status": "reversed", "route_reversal_id": rev.get("id"), "payout_reversed_at": _now().isoformat()}})
        return True
    except Exception as e:
        logger.error(f"transfer reversal failed for {b.get('_id')}: {e}")
        await db.bookings.update_one({"_id": b["_id"]}, {"$set": {"payout_auto_error": f"Reversal failed: {e}"[:200]}})
        return False


async def settle_released_transfers() -> int:
    """Mark Route payouts as paid once Razorpay has released them to the host."""
    n = 0
    now = _now()
    async for b in db.bookings.find({"payout_method": "route", "payout_status": "scheduled"}):
        rel = _to_utc(b.get("payout_release_at"))
        if rel and rel > now:
            continue
        try:
            tr = await _rzp("GET", f"/v1/transfers/{b['route_transfer_id']}")
        except Exception:
            continue
        if tr.get("on_hold") is False or tr.get("settlement_status") in ("settled", "processed"):
            await db.bookings.update_one({"_id": b["_id"]}, {"$set": {
                "payout_status": "paid", "payout_reference": tr.get("recipient_settlement_id") or tr.get("id"),
                "payout_at": now.isoformat(), "payout_by": "razorpay_route"}})
            try:
                from features import notify
                await notify(b.get("host_id"), "payout", "Payout released",
                             f"₹{_money(b.get('payout_amount')):,.0f} has been released to your bank account by Razorpay.",
                             "/host/dashboard?tab=earnings")
            except Exception:
                pass
            n += 1
    return n


async def _settle_loop():
    while True:
        await asyncio.sleep(3600)
        try:
            if (await route_state())["active"]:
                await settle_released_transfers()
        except Exception as e:
            logger.error(f"settle loop: {e}")


async def start_payout_jobs():
    asyncio.create_task(_settle_loop())


# ------------------------------------------------------------- admin settings

class PayoutSettingsIn(BaseModel):
    auto_enabled: Optional[bool] = None
    hold_days_after_checkin: Optional[int] = Field(default=None, ge=0, le=14)


@router.get("/admin/settings/payouts")
async def admin_get_payout_settings(current_user: User = Depends(get_current_user)):
    if current_user.role != "super_admin":
        raise HTTPException(status_code=403, detail="Super Admin access required")
    st = await route_state()
    st["connected_hosts"] = await db.users.count_documents({"route_account.status": "activated"})
    st["pending_hosts"] = await db.users.count_documents({"route_account.id": {"$exists": True},
                                                           "route_account.status": {"$ne": "activated"}})
    return st


@router.put("/admin/settings/payouts")
async def admin_save_payout_settings(data: PayoutSettingsIn, current_user: User = Depends(get_current_user)):
    if current_user.role != "super_admin":
        raise HTTPException(status_code=403, detail="Super Admin access required")
    upd = {k: v for k, v in data.model_dump().items() if v is not None}
    upd["updated_at"] = _now().isoformat()
    await db.settings.update_one({"_id": "payouts"}, {"$set": upd}, upsert=True)
    return await admin_get_payout_settings(current_user)


@router.post("/admin/payouts/{booking_id}/auto")
async def admin_retry_auto_payout(booking_id: str, current_user: User = Depends(get_current_user)):
    from server import require_perm
    require_perm(current_user, "payouts")
    b = await db.bookings.find_one({"$or": [{"_id": oid(booking_id)}, {"id": booking_id}]})
    if not b:
        raise HTTPException(status_code=404, detail="Booking not found")
    if not (await route_state())["active"]:
        raise HTTPException(status_code=400, detail="Automatic payouts are off or Razorpay live keys are not saved")
    tr = await schedule_transfer(b)
    if not tr:
        fresh = await db.bookings.find_one({"_id": b["_id"]}) or {}
        raise HTTPException(status_code=400, detail=fresh.get("payout_auto_error") or "This payout cannot be sent automatically")
    return {"message": "Payout scheduled with Razorpay", "transfer_id": tr["id"]}


# --------------------------------------------------------------- host connect

class ConnectIn(BaseModel):
    phone: Optional[str] = Field(default=None, max_length=15)


def _route_view(acc: dict) -> dict:
    return {"account_id": acc.get("id"), "status": acc.get("status") or ("created" if acc.get("id") else "not_connected"),
            "connected_at": acc.get("created_at"), "message": acc.get("message")}


@router.get("/host/auto-payouts")
async def host_auto_payouts(current_user: User = Depends(get_current_user)):
    if current_user.role not in ("host", "super_admin"):
        raise HTTPException(status_code=403, detail="Host access required")
    u = await db.users.find_one({"_id": oid(current_user.id)}, {"route_account": 1}) or {}
    st = await route_state()
    return {"available": st["active"], **_route_view(u.get("route_account") or {})}


@router.post("/host/auto-payouts/connect")
async def host_connect_auto_payouts(data: ConnectIn = ConnectIn(), current_user: User = Depends(get_current_user)):
    import re
    from features import _decrypt
    if current_user.role not in ("host", "super_admin"):
        raise HTTPException(status_code=403, detail="Host access required")
    if not (await route_state())["active"]:
        raise HTTPException(status_code=400, detail="Automatic payouts are not switched on yet. Your payouts are sent by GoBnB by bank transfer.")
    u = await db.users.find_one({"_id": oid(current_user.id)}) or {}
    acc = u.get("route_account") or {}
    if acc.get("id"):
        return await host_refresh_auto_payouts(current_user)
    d = u.get("payout_details") or {}
    number = _decrypt(d.get("account_number_enc", "")) if d.get("account_number_enc") else ""
    if not (d.get("account_holder") and number and d.get("ifsc")):
        raise HTTPException(status_code=400, detail="Please save your bank account number and IFSC in Payout details first.")
    phone = re.sub(r"\D", "", data.phone or u.get("phone") or "")[-10:]
    if len(phone) != 10:
        raise HTTPException(status_code=400, detail="Please add your 10-digit mobile number.")
    body = {
        "type": "route",
        "tnc_accepted": True,
        "reference_id": str(u["_id"])[-20:],
        "legal_business_name": d["account_holder"][:100],
        "business_type": "individual",
        "email": u.get("email"),
        "phone": f"+91{phone}",
        "contact_name": (u.get("name") or d["account_holder"])[:100],
        "notes": {"gobnb_user_id": str(u["_id"])},
        "settlement_accounts": [{
            "method": "bank_account",
            "bank_account": {"account_number": number, "beneficiary_name": d["account_holder"][:100],
                             "code_type": "ifsc", "code": d["ifsc"], "currency": "INR", "is_default": True},
        }],
    }
    if d.get("pan"):
        body["legal_info"] = {"pan": d["pan"]}
    try:
        res = await _rzp("POST", "/v2/accounts", json=body, idem=f"gobnb-acc-{u['_id']}-{uuid.uuid4().hex[:6]}")
    except RuntimeError as e:
        raise HTTPException(status_code=400, detail=f"Razorpay could not create your payout account: {e}")
    status = res.get("status") or "created"
    await db.users.update_one({"_id": u["_id"]}, {"$set": {"route_account": {
        "id": res.get("id"), "status": status, "created_at": _now().isoformat()}}})
    return {"available": True, **_route_view({"id": res.get("id"), "status": status, "created_at": _now().isoformat()})}


@router.post("/host/auto-payouts/refresh")
async def host_refresh_auto_payouts(current_user: User = Depends(get_current_user)):
    if current_user.role not in ("host", "super_admin"):
        raise HTTPException(status_code=403, detail="Host access required")
    u = await db.users.find_one({"_id": oid(current_user.id)}, {"route_account": 1}) or {}
    acc = u.get("route_account") or {}
    if not acc.get("id"):
        raise HTTPException(status_code=400, detail="Not connected yet")
    try:
        res = await _rzp("GET", f"/v2/accounts/{acc['id']}")
        acc["status"] = res.get("status") or acc.get("status")
        reqs = ((res.get("requirements") or {}).get("fields") or []) if isinstance(res.get("requirements"), dict) else []
        acc["message"] = "; ".join(str(r.get("reason") or r.get("field_reference")) for r in reqs[:3]) or None
        await db.users.update_one({"_id": u["_id"]}, {"$set": {"route_account": acc}})
    except RuntimeError as e:
        acc["message"] = str(e)
    return {"available": (await route_state())["active"], **_route_view(acc)}
