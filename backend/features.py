"""
GoBnB advanced features:
payments (Razorpay), cancellations + refunds, photo uploads, reviews,
wishlist, notifications (in-app + email), password reset, account deletion,
real host earnings/stats and real admin refunds.

Imported at the bottom of server.py, after every shared helper exists.
"""
import asyncio
import hashlib
import hmac
import math
import io
import os
import secrets
import smtplib
import uuid
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
from typing import List, Optional

import httpx
from bson import ObjectId
from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile
from fastapi.responses import Response
from motor.motor_asyncio import AsyncIOMotorGridFSBucket
from pydantic import BaseModel, Field

from server import (  # noqa: E402  (circular import is safe: server is fully loaded)
    require_perm, has_perm, optional_user,
    User,
    _has_date_conflict,
    _has_date_conflict_excluding,
    _to_utc,
    db,
    get_current_user,
    get_password_hash,
    logger,
    oid,
    prop_query,
    verify_password,
    ws_manager,
)

router = APIRouter(prefix="/api")

# ---------------------------------------------------------------- settings

# Payment settings are edited by the Super Admin (Admin > System Settings > Payments)
# and stored in the `settings` collection; the secret is encrypted at rest.
# Environment variables are only the starting defaults.
ENV_PAYMENT_DEFAULTS = {
    "razorpay_key_id": os.environ.get("RAZORPAY_KEY_ID", ""),
    "razorpay_key_secret": os.environ.get("RAZORPAY_KEY_SECRET", ""),
    "razorpay_webhook_secret": os.environ.get("RAZORPAY_WEBHOOK_SECRET", ""),
    # Demo mode lets the whole booking flow be tested without real money.
    "allow_demo": os.environ.get("PAYMENTS_DEMO_MODE", "true").lower() != "false",
    "guest_service_fee_percent": float(os.environ.get("GUEST_SERVICE_FEE_PERCENT", "12")),
    "host_commission_percent": float(os.environ.get("HOST_COMMISSION_PERCENT", "0")),
}
UNPAID_HOLD_MINUTES = 30  # an unpaid booking request holds the dates this long

def _url(v: str) -> str:
    v = (v or "").strip().rstrip("/")
    return v if not v or "://" in v else "https://" + v  # Render blueprints pass bare hosts


PUBLIC_WEB_URL = _url(os.environ.get("PUBLIC_WEB_URL", "http://localhost:3000"))
PUBLIC_API_URL = _url(os.environ.get("PUBLIC_API_URL", "") or os.environ.get("RENDER_EXTERNAL_URL", ""))

SMTP_HOST = os.environ.get("SMTP_HOST", "")
SMTP_PORT = int(os.environ.get("SMTP_PORT", "587"))
SMTP_USER = os.environ.get("SMTP_USER", "")
SMTP_PASSWORD = os.environ.get("SMTP_PASSWORD", "")
EMAIL_FROM = os.environ.get("EMAIL_FROM", SMTP_USER or "no-reply@gobnb.app")

MAX_UPLOAD_BYTES = 8 * 1024 * 1024
ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"}

CANCELLATION_POLICIES = {
    # (days before check-in, refund % of the stay subtotal) checked in order
    "flexible": [(1, 100), (0, 0)],
    "moderate": [(5, 100), (1, 50), (0, 0)],
    "strict": [(14, 100), (7, 50), (0, 0)],
}

fs_bucket = AsyncIOMotorGridFSBucket(db, bucket_name="uploads")


def _fernet():
    from cryptography.fernet import Fernet
    from server import SECRET_KEY
    import base64
    return Fernet(base64.urlsafe_b64encode(hashlib.sha256(("gobnb-settings:" + SECRET_KEY).encode()).digest()))


def _encrypt(value: str) -> str:
    return _fernet().encrypt(value.encode()).decode() if value else ""


def _decrypt(value: str) -> str:
    if not value:
        return ""
    try:
        return _fernet().decrypt(value.encode()).decode()
    except Exception:
        logger.error("Could not decrypt a stored secret (JWT_SECRET changed?). Re-enter it in Admin > Settings.")
        return ""


class PaySettings:
    def __init__(self, d: dict):
        self.key_id = d.get("razorpay_key_id") or ""
        self.key_secret = d.get("razorpay_key_secret") or ""
        self.webhook_secret = d.get("razorpay_webhook_secret") or ""
        self.allow_demo = bool(d.get("allow_demo", True))
        self.fee_pct = float(d.get("guest_service_fee_percent", 12))
        self.commission_pct = float(d.get("host_commission_percent", 0))

    @property
    def live(self) -> bool:
        return bool(self.key_id and self.key_secret)

    @property
    def demo(self) -> bool:
        return not self.live and self.allow_demo

    @property
    def mode(self) -> str:
        if self.live:
            return "test" if self.key_id.startswith("rzp_test_") else "live"
        return "demo" if self.allow_demo else "disabled"


async def get_pay_settings() -> PaySettings:
    d = dict(ENV_PAYMENT_DEFAULTS)
    row = await db.settings.find_one({"_id": "payments"})
    if row:
        for k in ("razorpay_key_id", "allow_demo", "guest_service_fee_percent", "host_commission_percent"):
            if row.get(k) is not None:
                d[k] = row[k]
        for k in ("razorpay_key_secret", "razorpay_webhook_secret"):
            if row.get(k):
                d[k] = _decrypt(row[k])
    return PaySettings(d)


def now_utc():
    return datetime.now(timezone.utc)


def money(x: float) -> float:
    return round(float(x or 0), 2)


def price_breakdown(price_per_night: float, nights: int, fee_pct: float = 12, commission_pct: float = 0) -> dict:
    subtotal = money(price_per_night * nights)
    service_fee = money(subtotal * fee_pct / 100)
    host_commission = money(subtotal * commission_pct / 100)
    return {
        "subtotal": subtotal,
        "service_fee": service_fee,
        "total_price": money(subtotal + service_fee),
        "host_commission": host_commission,
        "host_payout": money(subtotal - host_commission),
    }


async def find_booking(booking_id: str):
    return await db.bookings.find_one({"$or": [{"id": booking_id}, {"_id": oid(booking_id)}]})


def booking_key(booking: dict) -> dict:
    return {"_id": booking["_id"]}


def clean(doc: dict) -> dict:
    if doc is None:
        return doc
    doc = dict(doc)
    if "_id" in doc:
        doc["id"] = doc.get("id") or str(doc["_id"])
        del doc["_id"]
    for k, v in list(doc.items()):
        if isinstance(v, ObjectId):
            doc[k] = str(v)
        elif isinstance(v, datetime):
            doc[k] = v.isoformat()
    doc.pop("password", None)
    return doc


# ------------------------------------------------------------ notifications

def _send_email_sync(to: str, subject: str, text: str):
    msg = EmailMessage()
    msg["From"] = EMAIL_FROM
    msg["To"] = to
    msg["Subject"] = subject
    msg.set_content(text)
    with smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=15) as s:
        s.starttls()
        if SMTP_USER:
            s.login(SMTP_USER, SMTP_PASSWORD)
        s.send_message(msg)


async def send_email(to: Optional[str], subject: str, text: str, button: Optional[tuple] = None, kind: str = "general"):
    """Send an email through the SMTP settings in Admin > System Settings > Email (or env vars)."""
    from mailer import send_mail
    await send_mail(to, subject, text, button, kind=kind)


async def notify(user_id: str, type_: str, title: str, body: str = "", link: str = "", email: bool = True):
    """Store an in-app notification, push it live over WebSocket, and email it."""
    if not user_id:
        return
    note = {
        "id": str(uuid.uuid4()),
        "user_id": str(user_id),
        "type": type_,
        "title": title,
        "body": body,
        "link": link,
        "is_read": False,
        "created_at": now_utc().isoformat(),
    }
    await db.notifications.insert_one(dict(note))
    try:
        await ws_manager.send_personal_message({"type": "notification", "notification": note}, str(user_id))
    except Exception:
        pass
    try:  # phone / browser pop-up (push.py); never blocks or breaks the request
        from push import push_in_background
        push_in_background(str(user_id), type_, title, body, link)
    except Exception:
        pass
    if email:
        user = await db.users.find_one({"_id": oid(user_id)})
        if user and user.get("is_active", True) and not user.get("deleted"):
            url = f"{PUBLIC_WEB_URL}{link}" if link else PUBLIC_WEB_URL
            await send_email(user.get("email"), title, body, ("Open GoBnB", url), kind=type_)


@router.get("/notifications")
async def list_notifications(limit: int = 30, current_user: User = Depends(get_current_user)):
    items = await db.notifications.find({"user_id": str(current_user.id)}, {"_id": 0}) \
        .sort("created_at", -1).limit(min(limit, 100)).to_list(100)
    unread = await db.notifications.count_documents({"user_id": str(current_user.id), "is_read": False})
    return {"items": items, "unread": unread}


@router.post("/notifications/read-all")
async def read_all_notifications(current_user: User = Depends(get_current_user)):
    await db.notifications.update_many({"user_id": str(current_user.id), "is_read": False}, {"$set": {"is_read": True}})
    return {"ok": True}


@router.post("/notifications/{notification_id}/read")
async def read_notification(notification_id: str, current_user: User = Depends(get_current_user)):
    await db.notifications.update_one({"id": notification_id, "user_id": str(current_user.id)}, {"$set": {"is_read": True}})
    return {"ok": True}


# ------------------------------------------------------------------ config

@router.get("/config")
async def public_config():
    """Values the apps need: fees, payment mode, policies."""
    ps = await get_pay_settings()
    return {
        "payments": {
            "provider": "razorpay",
            "demo": ps.demo,
            "enabled": ps.live or ps.demo,
            "key_id": ps.key_id or None,
            "currency": "INR",
        },
        "guest_service_fee_percent": ps.fee_pct,
        "host_commission_percent": ps.commission_pct,
        "cancellation_policies": {
            "flexible": "Full refund up to 24 hours before check-in.",
            "moderate": "Full refund up to 5 days before check-in, 50% up to 24 hours before.",
            "strict": "Full refund up to 14 days before check-in, 50% up to 7 days before.",
        },
    }


# ---------------------------------------------------------------- payments

class PaymentOrderIn(BaseModel):
    booking_id: str
    plan: Optional[str] = "full"  # "full" or "part" (pay PART_PAY_PERCENT now, the rest at the property)


PART_PAY_PERCENT = 25  # MakeMyTrip / Agoda style "pay a part now, rest at the property" (host opts in per listing)


def part_pay_split(total: float) -> tuple:
    advance = money(math.ceil(float(total) * PART_PAY_PERCENT / 100))
    return advance, money(float(total) - advance)


class PaymentVerifyIn(BaseModel):
    booking_id: str
    razorpay_order_id: Optional[str] = None
    razorpay_payment_id: Optional[str] = None
    razorpay_signature: Optional[str] = None
    demo: bool = False


async def _razorpay(method: str, path: str, json: Optional[dict] = None, ps: Optional[PaySettings] = None) -> dict:
    ps = ps or await get_pay_settings()
    if not ps.live:
        raise HTTPException(status_code=503, detail="Online payments are not set up yet")
    async with httpx.AsyncClient(timeout=20, auth=(ps.key_id, ps.key_secret)) as c:
        r = await c.request(method, f"https://api.razorpay.com/v1{path}", json=json)
    if r.status_code >= 400:
        logger.error(f"Razorpay {path} failed: {r.status_code} {r.text[:300]}")
        raise HTTPException(status_code=502, detail="Payment provider error. Please try again.")
    return r.json()


async def _ensure_breakdown(booking: dict) -> dict:
    """Older bookings have no fee breakdown; add it so payments and payouts work."""
    if booking.get("subtotal") is not None:
        return booking
    nights = booking.get("nights")
    ci, co = _to_utc(booking.get("check_in")), _to_utc(booking.get("check_out"))
    if not nights and ci and co:
        nights = max((co - ci).days, 1)
    prop = await db.properties.find_one(prop_query(str(booking.get("property_id"))))
    ppn = (prop or {}).get("price_per_night") or (booking.get("total_price", 0) / max(nights or 1, 1))
    ps = await get_pay_settings()
    bd = price_breakdown(ppn, nights or 1, ps.fee_pct, ps.commission_pct)
    await db.bookings.update_one(booking_key(booking), {"$set": {**bd, "nights": nights}})
    booking.update(bd)
    return booking


@router.post("/payments/order")
async def create_payment_order(data: PaymentOrderIn, current_user: User = Depends(get_current_user)):
    booking = await find_booking(data.booking_id)
    if not booking or booking.get("guest_id") != str(current_user.id):
        raise HTTPException(status_code=404, detail="Booking not found")
    if booking.get("payment_status") == "paid":
        raise HTTPException(status_code=400, detail="This booking is already paid")
    if booking.get("status") not in ("pending", "confirmed"):
        raise HTTPException(status_code=400, detail="This booking can no longer be paid")
    booking = await _ensure_breakdown(booking)
    plan_fields = {"payment_plan": "full", "advance_amount": None, "balance_due": 0}
    amount = float(booking["total_price"])
    if data.plan == "part":
        prop_pp = await db.properties.find_one(prop_query(str(booking.get("property_id"))), {"part_payment": 1})
        if not (prop_pp or {}).get("part_payment"):
            raise HTTPException(status_code=400, detail="This stay needs full payment online")
        advance, balance = part_pay_split(amount)
        plan_fields = {"payment_plan": "part", "advance_amount": advance, "balance_due": balance}
        amount = advance
    await db.bookings.update_one(booking_key(booking), {"$set": plan_fields})
    amount_paise = int(round(amount * 100))
    ps = await get_pay_settings()
    if not (ps.live or ps.demo):
        raise HTTPException(status_code=503, detail="Online payments are not set up yet. Please try later.")

    if ps.demo:
        order_id = f"demo_order_{uuid.uuid4().hex[:14]}"
    else:
        order = await _razorpay("POST", "/orders", ps=ps, json={
            "amount": amount_paise,
            "currency": "INR",
            "receipt": str(booking["_id"]),
            "notes": {"booking_id": str(booking["_id"])},
        })
        order_id = order["id"]

    await db.bookings.update_one(booking_key(booking), {"$set": {"payment_order_id": order_id}})
    prop = await db.properties.find_one(prop_query(str(booking.get("property_id"))))
    return {
        "demo": ps.demo,
        "key_id": ps.key_id or None,
        "order_id": order_id,
        "amount": amount_paise,
        "currency": "INR",
        "name": "GoBnB",
        "description": (prop or {}).get("title", "Stay booking"),
        "prefill": {"name": current_user.name, "email": current_user.email},
        "plan": plan_fields["payment_plan"],
        "part_payment": ({"allowed": True, "percent": PART_PAY_PERCENT,
                          "advance": part_pay_split(booking["total_price"])[0], "balance": part_pay_split(booking["total_price"])[1]}
                         if (prop or {}).get("part_payment") else {"allowed": False}),
    }


async def _mark_paid(booking: dict, payment_id: str, order_id: str, method: str):
    if booking.get("payment_status") == "paid":
        return
    part = booking.get("payment_plan") == "part" and booking.get("advance_amount")
    paid_now = float(booking["advance_amount"]) if part else float(booking.get("total_price") or 0)
    extra = {}
    if part:
        # The host collects the balance in person, so GoBnB transfers only what is left of their payout.
        balance = float(booking.get("balance_due") or 0)
        extra = {"host_payout_full": booking.get("host_payout"), "host_collects_at_property": balance,
                 "host_payout": money(max(0.0, float(booking.get("host_payout") or 0) - balance))}
    await db.bookings.update_one(booking_key(booking), {"$set": {
        "payment_status": "paid",
        "payment_id": payment_id,
        "payment_order_id": order_id,
        "payment_method": method,
        "paid_at": now_utc().isoformat(),
        "amount_paid": money(paid_now),
        **extra,
    }})
    booking.update(extra)
    await db.payments.insert_one({
        "id": str(uuid.uuid4()),
        "booking_id": str(booking["_id"]),
        "guest_id": booking.get("guest_id"),
        "host_id": booking.get("host_id"),
        "amount": money(paid_now),
        "currency": "INR",
        "provider": "razorpay" if method != "demo" else "demo",
        "payment_id": payment_id,
        "order_id": order_id,
        "status": "captured",
        "created_at": now_utc().isoformat(),
    })
    prop = await db.properties.find_one(prop_query(str(booking.get("property_id"))))
    title = (prop or {}).get("title", "your property")
    # Instant Book: confirm at once when the dates are still free.
    if (prop or {}).get("instant_book") and booking.get("status") == "pending" \
            and not await _has_date_conflict_excluding(booking):
        await db.bookings.update_one(booking_key(booking), {"$set": {
            "status": "confirmed", "confirmed_at": now_utc().isoformat(), "instant_booked": True}})
        from auto_payouts import schedule_transfer
        await schedule_transfer(booking)
        await notify(booking.get("guest_id"), "booking_confirmed", "Booking confirmed!",
                     f"Your stay at {title} is confirmed (Instant Book).", "/dashboard", email=False)
        await notify(booking.get("host_id"), "booking_confirmed", "New Instant Book reservation",
                     f"A guest has paid and booked {title}. The booking is confirmed.", "/host/dashboard", email=False)
        await _paid_emails(booking, True)
        return
    await notify(booking.get("host_id"), "booking_request", "New booking request",
                 f"A guest has paid and requested to stay at {title}. Please accept or decline within 24 hours.",
                 "/host/dashboard", email=False)
    await notify(booking.get("guest_id"), "booking_requested", "Request sent to the host",
                 f"We received your payment for {title}. The host will reply within 24 hours.", "/dashboard", email=False)
    await _paid_emails(booking, False)


async def _paid_emails(booking: dict, confirmed: bool):
    try:
        from mailer import booking_paid_emails
        fresh = await db.bookings.find_one(booking_key(booking)) or booking
        await booking_paid_emails(fresh, confirmed)
    except Exception as e:  # never break a payment because of email
        logger.error(f"booking emails failed: {e}")


@router.post("/payments/verify")
async def verify_payment(data: PaymentVerifyIn, current_user: User = Depends(get_current_user)):
    booking = await find_booking(data.booking_id)
    if not booking or booking.get("guest_id") != str(current_user.id):
        raise HTTPException(status_code=404, detail="Booking not found")
    booking = await _ensure_breakdown(booking)
    ps = await get_pay_settings()

    if data.demo:
        if not ps.demo:
            raise HTTPException(status_code=400, detail="Demo payments are disabled")
        await _mark_paid(booking, f"demo_pay_{uuid.uuid4().hex[:14]}", booking.get("payment_order_id") or "demo", "demo")
        return {"status": "paid", "demo": True}

    if not (data.razorpay_order_id and data.razorpay_payment_id and data.razorpay_signature):
        raise HTTPException(status_code=400, detail="Missing payment details")
    if data.razorpay_order_id != booking.get("payment_order_id"):
        raise HTTPException(status_code=400, detail="Payment does not match this booking")
    expected = hmac.new(ps.key_secret.encode(),
                        f"{data.razorpay_order_id}|{data.razorpay_payment_id}".encode(),
                        hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, data.razorpay_signature):
        raise HTTPException(status_code=400, detail="Payment verification failed")
    await _mark_paid(booking, data.razorpay_payment_id, data.razorpay_order_id, "razorpay")
    return {"status": "paid"}


@router.post("/payments/webhook")
async def razorpay_webhook(request: Request):
    """Backup path: Razorpay tells us about captured payments even if the app closed."""
    body = await request.body()
    sig = request.headers.get("X-Razorpay-Signature", "")
    ps = await get_pay_settings()
    if not ps.webhook_secret:
        raise HTTPException(status_code=503, detail="Webhook not configured")
    expected = hmac.new(ps.webhook_secret.encode(), body, hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, sig):
        raise HTTPException(status_code=400, detail="Bad signature")
    event = await request.json()
    if event.get("event") in ("payment.captured", "order.paid"):
        entity = event.get("payload", {}).get("payment", {}).get("entity", {})
        order_id = entity.get("order_id")
        booking = await db.bookings.find_one({"payment_order_id": order_id}) if order_id else None
        if booking:
            await _mark_paid(booking, entity.get("id"), order_id, "razorpay")
    return {"ok": True}


async def refund_booking(booking: dict, amount: float, reason: str, initiated_by: str) -> dict:
    """Refund money for a paid booking (Razorpay or demo) and keep a record."""
    paid_online = float(booking.get("amount_paid") or booking.get("total_price") or 0)
    amount = money(min(float(amount), paid_online))  # part payments: never refund more than was paid online
    record = {
        "id": str(uuid.uuid4()),
        "booking_id": str(booking["_id"]),
        "guest_id": booking.get("guest_id"),
        "host_id": booking.get("host_id"),
        "booking_amount": booking.get("total_price"),
        "refund_amount": amount,
        "refund_percentage": round(100 * amount / booking["total_price"]) if booking.get("total_price") else 0,
        "reason": reason,
        "initiated_by": initiated_by,
        "status": "not_required",
        "created_at": now_utc().isoformat(),
    }
    if booking.get("payment_status") != "paid" or amount <= 0:
        record["status"] = "not_required" if booking.get("payment_status") != "paid" else "no_refund"
    elif booking.get("payment_method") == "demo" or str(booking.get("payment_id", "")).startswith("demo_"):
        record.update(status="processed", provider_refund_id=f"demo_rfnd_{uuid.uuid4().hex[:10]}")
    else:
        try:
            r = await _razorpay("POST", f"/payments/{booking['payment_id']}/refund",
                                json={"amount": int(round(amount * 100)), "notes": {"booking_id": str(booking["_id"])}})
            record.update(status="processed", provider_refund_id=r.get("id"))
        except HTTPException:
            record["status"] = "failed"  # admin can retry from the Refunds page
    await db.refunds.insert_one(dict(record))
    if record["status"] == "processed":
        new_status = "refunded" if amount >= paid_online else "partially_refunded"
        await db.bookings.update_one(booking_key(booking), {"$set": {"payment_status": new_status, "refund_amount": amount}})
    return clean(record)


# ---------------------------------------------------- cancellation / refunds

def cancellation_refund(booking: dict, policy: str, by_host: bool = False) -> dict:
    """How much a guest gets back if the booking is cancelled now."""
    total = booking.get("total_price") or 0
    subtotal = booking.get("subtotal") or total
    fee = booking.get("service_fee") or 0
    if by_host or booking.get("status") == "pending":
        return {"percent": 100, "amount": money(total)}
    check_in = _to_utc(booking.get("check_in"))
    days = (check_in - now_utc()).total_seconds() / 86400 if check_in else 0
    pct = 0
    for min_days, p in CANCELLATION_POLICIES.get(policy or "flexible", CANCELLATION_POLICIES["flexible"]):
        if days >= min_days:
            pct = p
            break
    # service fee is refunded only on a full refund
    amount = subtotal * pct / 100 + (fee if pct == 100 else 0)
    return {"percent": pct, "amount": money(amount)}


@router.get("/bookings/{booking_id}/cancel-preview")
async def cancel_preview(booking_id: str, current_user: User = Depends(get_current_user)):
    booking = await find_booking(booking_id)
    if not booking or booking.get("guest_id") != str(current_user.id):
        raise HTTPException(status_code=404, detail="Booking not found")
    booking = await _ensure_breakdown(booking)
    prop = await db.properties.find_one(prop_query(str(booking.get("property_id"))))
    policy = (prop or {}).get("cancellation_policy", "flexible")
    r = cancellation_refund(booking, policy)
    if booking.get("payment_status") != "paid":
        r = {"percent": 0, "amount": 0}
    return {"policy": policy, "refund_percent": r["percent"], "refund_amount": r["amount"],
            "paid": booking.get("payment_status") == "paid", "total_price": booking.get("total_price")}


class CancelIn(BaseModel):
    reason: Optional[str] = ""


@router.post("/bookings/{booking_id}/cancel")
async def cancel_booking(booking_id: str, data: CancelIn = CancelIn(), current_user: User = Depends(get_current_user)):
    booking = await find_booking(booking_id)
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")
    uid = str(current_user.id)
    by_host = booking.get("host_id") == uid or current_user.role == "super_admin"
    if booking.get("guest_id") != uid and not by_host:
        raise HTTPException(status_code=403, detail="Not authorized")
    if booking.get("status") not in ("pending", "confirmed"):
        raise HTTPException(status_code=400, detail=f"A {booking.get('status')} booking cannot be cancelled")
    check_out = _to_utc(booking.get("check_out"))
    if check_out and check_out < now_utc():
        raise HTTPException(status_code=400, detail="This stay is already over")
    booking = await _ensure_breakdown(booking)
    prop = await db.properties.find_one(prop_query(str(booking.get("property_id"))))
    policy = (prop or {}).get("cancellation_policy", "flexible")
    r = cancellation_refund(booking, policy, by_host=by_host)

    await db.bookings.update_one(booking_key(booking), {"$set": {
        "status": "cancelled",
        "cancelled_by": "host" if by_host and booking.get("guest_id") != uid else "guest",
        "cancel_reason": data.reason or "",
        "cancelled_at": now_utc().isoformat(),
    }})
    # Take back an automatic (Route) host payout first, so the refund has the money.
    from auto_payouts import reverse_transfer
    await reverse_transfer(booking, data.reason or "Booking cancelled")
    refund = await refund_booking(booking, r["amount"], data.reason or "Booking cancelled", uid)
    title = (prop or {}).get("title", "the property")
    other = booking.get("host_id") if booking.get("guest_id") == uid else booking.get("guest_id")
    msg = f"The booking at {title} was cancelled."
    if refund["status"] == "processed":
        msg += f" Refund of ₹{refund['refund_amount']:,.0f} has been started (5-7 working days)."
    await notify(other, "booking_cancelled", "Booking cancelled", msg,
                 "/dashboard" if other == booking.get("guest_id") else "/host/dashboard")
    return {"status": "cancelled", "refund": refund}


# -------------------------------------------------------- uploads (GridFS)

def _process_image(raw: bytes) -> tuple:
    """Resize to max 1600px and re-encode as JPEG (smaller, strips metadata)."""
    try:
        from PIL import Image, ImageOps
        try:
            import pillow_heif  # optional HEIC support (iPhone photos)
            pillow_heif.register_heif_opener()
        except Exception:
            pass
        img = Image.open(io.BytesIO(raw))
        img = ImageOps.exif_transpose(img)
        img.thumbnail((1600, 1600))
        if img.mode not in ("RGB", "L"):
            img = img.convert("RGB")
        out = io.BytesIO()
        img.save(out, "JPEG", quality=82, optimize=True, progressive=True)
        return out.getvalue(), "image/jpeg"
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Could not read this image ({e.__class__.__name__})")


@router.post("/uploads")
async def upload_image(request: Request, file: UploadFile = File(...), current_user: User = Depends(get_current_user)):
    if file.content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(status_code=400, detail="Only JPG, PNG, WEBP or HEIC images are allowed")
    raw = await file.read(MAX_UPLOAD_BYTES + 1)
    if len(raw) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=400, detail="Image is larger than 8 MB")
    data, ctype = await asyncio.to_thread(_process_image, raw)
    file_id = await fs_bucket.upload_from_stream(
        file.filename or "image.jpg", data,
        metadata={"content_type": ctype, "owner_id": str(current_user.id), "created_at": now_utc().isoformat()},
    )
    base = PUBLIC_API_URL or str(request.base_url).rstrip("/")
    return {"id": str(file_id), "url": f"{base}/api/uploads/{file_id}"}


@router.get("/uploads/{file_id}")
async def get_upload(file_id: str):
    if not ObjectId.is_valid(file_id):
        raise HTTPException(status_code=404, detail="Not found")
    try:
        stream = await fs_bucket.open_download_stream(ObjectId(file_id))
    except Exception:
        raise HTTPException(status_code=404, detail="Not found")
    data = await stream.read()
    ctype = (stream.metadata or {}).get("content_type", "image/jpeg")
    return Response(content=data, media_type=ctype, headers={"Cache-Control": "public, max-age=31536000, immutable"})


# ------------------------------------------------------------------ reviews

class ReviewIn(BaseModel):
    booking_id: str
    rating: int = Field(ge=1, le=5)
    comment: str = Field(min_length=3, max_length=2000)
    cleanliness: Optional[int] = Field(default=None, ge=1, le=5)
    accuracy: Optional[int] = Field(default=None, ge=1, le=5)
    location: Optional[int] = Field(default=None, ge=1, le=5)
    value: Optional[int] = Field(default=None, ge=1, le=5)
    photos: Optional[List[str]] = None  # up to 6 photo URLs from POST /api/uploads


class ReplyIn(BaseModel):
    reply: str = Field(min_length=1, max_length=2000)


async def _refresh_rating(property_id: str):
    agg = await db.reviews.aggregate([
        {"$match": {"property_id": property_id}},
        {"$group": {"_id": None, "avg": {"$avg": "$rating"}, "n": {"$sum": 1}}},
    ]).to_list(1)
    avg, n = (round(agg[0]["avg"], 2), agg[0]["n"]) if agg and agg[0].get("avg") is not None else (None, 0)
    await db.properties.update_one(prop_query(property_id), {"$set": {"rating_avg": avg, "review_count": n}})


@router.post("/reviews")
async def create_review(data: ReviewIn, current_user: User = Depends(get_current_user)):
    booking = await find_booking(data.booking_id)
    if not booking or booking.get("guest_id") != str(current_user.id):
        raise HTTPException(status_code=404, detail="Booking not found")
    if booking.get("status") not in ("confirmed", "completed"):
        raise HTTPException(status_code=400, detail="You can review only stays that were confirmed")
    check_in = _to_utc(booking.get("check_in"))
    if check_in and check_in > now_utc():
        raise HTTPException(status_code=400, detail="You can write a review after your stay starts")
    if await db.reviews.find_one({"booking_id": str(booking["_id"])}):
        raise HTTPException(status_code=400, detail="You have already reviewed this stay")
    prop_id = str(booking.get("property_id"))
    review = {
        "id": str(uuid.uuid4()),
        "booking_id": str(booking["_id"]),
        "property_id": prop_id,
        "host_id": booking.get("host_id"),
        "guest_id": str(current_user.id),
        "guest_name": current_user.name,
        "guest_avatar": current_user.avatar_url,
        **data.model_dump(exclude={"booking_id", "photos"}),
        "photos": [u for u in (data.photos or []) if isinstance(u, str) and "/api/uploads/" in u and len(u) < 500][:6],
        "host_reply": None,
        "created_at": now_utc().isoformat(),
    }
    await db.reviews.insert_one(dict(review))
    await _refresh_rating(prop_id)
    await notify(booking.get("host_id"), "review", f"New {data.rating}-star review",
                 f"{current_user.name}: {data.comment[:140]}", "/host/dashboard")
    return review


@router.get("/properties/{property_id}/reviews")
async def property_reviews(property_id: str, limit: int = 50, viewer=Depends(optional_user)):
    prop = await db.properties.find_one(prop_query(property_id))
    if not prop:
        raise HTTPException(status_code=404, detail="Property not found")
    ids = list({property_id, str(prop["_id"]), str(prop.get("id") or prop["_id"])})
    items = await db.reviews.find({"property_id": {"$in": ids}}, {"_id": 0}).sort("created_at", -1).limit(min(limit, 200)).to_list(200)
    n = len(items)
    avg = round(sum(r["rating"] for r in items) / n, 2) if n else None
    if viewer:
        from safety import blocked_ids_for
        hide = set(await blocked_ids_for(str(viewer.id)))
        if hide:
            items = [r for r in items if r.get("guest_id") not in hide]
    cats = {}
    for c in ("cleanliness", "accuracy", "location", "value"):
        vals = [r[c] for r in items if r.get(c)]
        cats[c] = round(sum(vals) / len(vals), 1) if vals else None
    photos = [{"url": u, "review_id": r.get("id"), "guest_name": r.get("guest_name")} for r in items for u in (r.get("photos") or [])][:30]
    return {"average": avg, "count": n, "categories": cats, "items": items, "photos": photos}


@router.get("/host/reviews")
async def host_reviews(current_user: User = Depends(get_current_user)):
    if current_user.role not in ("host", "super_admin"):
        raise HTTPException(status_code=403, detail="Host access required")
    items = await db.reviews.find({"host_id": str(current_user.id)}, {"_id": 0}).sort("created_at", -1).to_list(500)
    props = {}
    for r in items:
        pid = r["property_id"]
        if pid not in props:
            p = await db.properties.find_one(prop_query(pid))
            props[pid] = (p or {}).get("title", "Property")
        r["property_name"] = props[pid]
    n = len(items)
    return {
        "average": round(sum(r["rating"] for r in items) / n, 2) if n else None,
        "count": n,
        "distribution": {str(s): sum(1 for r in items if r["rating"] == s) for s in range(5, 0, -1)},
        "items": items,
    }


@router.post("/reviews/{review_id}/reply")
async def reply_review(review_id: str, data: ReplyIn, current_user: User = Depends(get_current_user)):
    review = await db.reviews.find_one({"id": review_id})
    if not review or (review.get("host_id") != str(current_user.id) and current_user.role != "super_admin"):
        raise HTTPException(status_code=404, detail="Review not found")
    await db.reviews.update_one({"id": review_id}, {"$set": {"host_reply": data.reply, "host_reply_at": now_utc().isoformat()}})
    await notify(review.get("guest_id"), "review_reply", "The host replied to your review", data.reply[:140], "/dashboard", email=False)
    return {"ok": True}


# ----------------------------------------------------------------- wishlist

@router.get("/wishlist")
async def get_wishlist(current_user: User = Depends(get_current_user)):
    rows = await db.wishlists.find({"user_id": str(current_user.id)}).sort("created_at", -1).to_list(500)
    out = []
    for w in rows:
        p = await db.properties.find_one(prop_query(w["property_id"]))
        if p and p.get("is_approved"):
            from ai_pricing import apply_public_price
            await apply_public_price(p)
            p["id"] = str(p["_id"])
            out.append(clean(p))
    return out


@router.get("/wishlist/ids")
async def get_wishlist_ids(current_user: User = Depends(get_current_user)):
    rows = await db.wishlists.find({"user_id": str(current_user.id)}, {"property_id": 1}).to_list(1000)
    return [r["property_id"] for r in rows]


@router.post("/wishlist/{property_id}")
async def add_wishlist(property_id: str, current_user: User = Depends(get_current_user)):
    p = await db.properties.find_one(prop_query(property_id))
    if not p:
        raise HTTPException(status_code=404, detail="Property not found")
    await db.wishlists.update_one(
        {"user_id": str(current_user.id), "property_id": property_id},
        {"$setOnInsert": {"created_at": now_utc().isoformat()}}, upsert=True)
    from stay_extras import remember_saved_price
    await remember_saved_price(str(current_user.id), property_id)
    return {"saved": True}


@router.delete("/wishlist/{property_id}")
async def remove_wishlist(property_id: str, current_user: User = Depends(get_current_user)):
    await db.wishlists.delete_one({"user_id": str(current_user.id), "property_id": property_id})
    return {"saved": False}


# ------------------------------------------------------------------ search

@router.get("/search")
async def search_properties(
    location: Optional[str] = None,
    property_type: Optional[str] = None,
    min_price: Optional[float] = None,
    max_price: Optional[float] = None,
    guests: Optional[int] = None,
    bedrooms: Optional[int] = None,
    amenities: Optional[str] = None,      # comma separated, all required
    check_in: Optional[str] = None,
    check_out: Optional[str] = None,
    sort: Optional[str] = None,           # price_asc | price_desc | rating | newest
    keyword: Optional[str] = None,        # regex-free words matched in title/description/location/amenities
    instant_book: Optional[bool] = None,  # only listings guests can book without waiting
    couple_friendly: Optional[bool] = None,
    local_id: Optional[bool] = None,
    pets: Optional[bool] = None,
    free_cancellation: Optional[bool] = None,
    star_host: Optional[bool] = None,
    day_use: Optional[bool] = None,
    part_payment: Optional[bool] = None,
    skip: int = 0,
    limit: int = 30,
    response: Response = None,
    _retry: bool = False,
):
    import re as _re
    q: dict = {"is_approved": True}
    if keyword:
        words = [_re.escape(w) for w in keyword.split("|") if w.strip()][:10]
        rx = {"$regex": "|".join(words), "$options": "i"}
        q["$and"] = [{"$or": [{"title": rx}, {"description": rx}, {"location": rx}, {"amenities": rx}]}]
    if location:
        from discovery import expand_location
        loc = "|".join(_re.escape(t) for t in expand_location(location))
        q["$or"] = [{"location": {"$regex": loc, "$options": "i"}}, {"title": {"$regex": loc, "$options": "i"}}]
    if property_type and property_type.lower() != "all":
        q["property_type"] = {"$regex": f"^{property_type}", "$options": "i"}
    price = {}
    if min_price is not None:
        price["$gte"] = min_price
    if max_price is not None:
        price["$lte"] = max_price
    if price:
        # AI-priced listings are checked against their real price for these dates below
        q.setdefault("$and", []).append({"$or": [{"ai_pricing": True}, {"price_per_night": price}]})
    if instant_book:
        q["instant_book"] = True
    if couple_friendly:
        q["couple_friendly"] = True
    if local_id:
        q["local_id_accepted"] = True
    if pets:
        q["pets_allowed"] = True
    if day_use:
        q["day_use"] = True
        q["day_use_price"] = {"$gt": 0}
    if part_payment:
        q["part_payment"] = True
    if free_cancellation:
        q["cancellation_policy"] = {"$in": ["flexible", None]}
    if guests:
        q["max_guests"] = {"$gte": guests}
    if bedrooms:
        q["bedrooms"] = {"$gte": bedrooms}
    if amenities:
        wanted = [a.strip() for a in amenities.split(",") if a.strip()]
        if wanted:
            q["amenities"] = {"$all": wanted}
    sort_spec = {"price_asc": [("price_per_night", 1)], "price_desc": [("price_per_night", -1)],
                 "rating": [("rating_avg", -1)], "newest": [("created_at", -1)]}.get(sort or "", None)
    cursor = db.properties.find(q)
    if sort_spec:
        cursor = cursor.sort(sort_spec)
    limit = min(limit, 100)
    rows = await cursor.skip(skip).to_list(limit * 3 if check_in and check_out else limit)

    ci = _to_utc(check_in) if check_in else None
    co = _to_utc(check_out) if check_out else None
    from ai_pricing import apply_public_price
    out = []
    for p in rows:
        pid = str(p["_id"])
        if ci and co and await _has_date_conflict(pid, ci, co):
            continue
        await apply_public_price(p, ci.date() if ci else None, co.date() if co else None)
        if p.get("ai_pricing_active") and ((min_price is not None and p["price_per_night"] < min_price)
                                           or (max_price is not None and p["price_per_night"] > max_price)):
            continue
        p["id"] = pid
        out.append(clean(p))
        if len(out) >= limit:
            break
    if sort in ("price_asc", "price_desc"):
        out.sort(key=lambda r: r.get("price_per_night") or 0, reverse=sort == "price_desc")
    from stay_extras import decorate_results
    await decorate_results(out)
    if star_host:
        out = [r for r in out if r.get("star_host")]
    if not out and location and not _retry and skip == 0:
        # Typo or unknown spelling ("Shimal", "Banglore"): search the place the guest most likely meant.
        from discovery import fuzzy_location
        place = fuzzy_location(location)
        if place and place["name"].lower() != location.strip().lower():
            out = await search_properties(location=place["name"], property_type=property_type, min_price=min_price,
                                          max_price=max_price, guests=guests, bedrooms=bedrooms, amenities=amenities,
                                          check_in=check_in, check_out=check_out, sort=sort, keyword=keyword,
                                          instant_book=instant_book, couple_friendly=couple_friendly, local_id=local_id,
                                          pets=pets, free_cancellation=free_cancellation, star_host=star_host,
                                          day_use=day_use, part_payment=part_payment,
                                          skip=0, limit=limit, response=None, _retry=True)
            if out and response is not None:
                response.headers["X-Search-Location"] = place["name"]
    return out


# ----------------------------------------------------------- auth: account

class ForgotIn(BaseModel):
    email: str


class ResetIn(BaseModel):
    token: str
    password: str = Field(min_length=6)


class ChangePasswordIn(BaseModel):
    current_password: str
    new_password: str = Field(min_length=6)


class DeleteAccountIn(BaseModel):
    password: Optional[str] = None
    confirm: str  # must be "DELETE"


@router.post("/auth/forgot-password")
async def forgot_password(data: ForgotIn):
    user = await db.users.find_one({"email": data.email.strip().lower()})
    if user and user.get("is_active", True) and not user.get("deleted"):
        token = secrets.token_urlsafe(32)
        await db.password_resets.insert_one({
            "token_hash": hashlib.sha256(token.encode()).hexdigest(),
            "user_id": str(user["_id"]),
            "expires_at": (now_utc() + timedelta(hours=1)).isoformat(),
            "used": False,
        })
        link = f"{PUBLIC_WEB_URL}/reset-password?token={token}"
        await send_email(user["email"], "Reset your GoBnB password",
                         f"Hi {user.get('name', '')},\n\nUse this link within 1 hour to set a new password:\n{link}\n\n"
                         "If you did not ask for this, you can ignore this email.")
    # Same answer either way, so nobody can find out which emails have accounts.
    return {"message": "If an account exists for this email, a reset link has been sent."}


@router.post("/auth/reset-password")
async def reset_password(data: ResetIn):
    h = hashlib.sha256(data.token.encode()).hexdigest()
    row = await db.password_resets.find_one({"token_hash": h, "used": False})
    if not row or _to_utc(row["expires_at"]) < now_utc():
        raise HTTPException(status_code=400, detail="This reset link is invalid or has expired")
    await db.users.update_one({"_id": oid(row["user_id"])}, {"$set": {"password": get_password_hash(data.password)}})
    await db.password_resets.update_many({"user_id": row["user_id"]}, {"$set": {"used": True}})
    return {"message": "Password updated. You can sign in now."}


@router.post("/auth/change-password")
async def change_password(data: ChangePasswordIn, current_user: User = Depends(get_current_user)):
    user = await db.users.find_one({"_id": oid(current_user.id)})
    if user.get("password") and not verify_password(data.current_password, user["password"]):
        raise HTTPException(status_code=400, detail="Current password is wrong")
    await db.users.update_one({"_id": user["_id"]}, {"$set": {"password": get_password_hash(data.new_password)}})
    return {"message": "Password changed"}


class ProfileIn(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=80)
    phone: Optional[str] = Field(default=None, max_length=20)
    avatar_url: Optional[str] = None


@router.put("/auth/me")
async def update_profile(data: ProfileIn, current_user: User = Depends(get_current_user)):
    upd = {k: v for k, v in data.model_dump().items() if v is not None}
    if upd:
        await db.users.update_one({"_id": oid(current_user.id)}, {"$set": upd})
    user = await db.users.find_one({"_id": oid(current_user.id)})
    return clean(user)


@router.post("/auth/become-host")
async def become_host(current_user: User = Depends(get_current_user)):
    """One app, two modes: a guest account can start hosting and still book trips."""
    if current_user.role == "guest":
        await db.users.update_one({"_id": oid(current_user.id)},
                                  {"$set": {"role": "host", "host_since": now_utc().isoformat()}})
    elif current_user.role != "host":
        raise HTTPException(status_code=400, detail="This account cannot switch to hosting")
    user = await db.users.find_one({"_id": oid(current_user.id)})
    return clean(user)


@router.delete("/auth/me")
async def delete_account(data: DeleteAccountIn, current_user: User = Depends(get_current_user)):
    """Store requirement (Google Play / App Store): users can delete their account in the app."""
    if (data.confirm or "").strip().upper() != "DELETE":
        raise HTTPException(status_code=400, detail='Type DELETE to confirm')
    user = await db.users.find_one({"_id": oid(current_user.id)})
    if user.get("password") and not verify_password(data.password or "", user["password"]):
        raise HTTPException(status_code=400, detail="Password is wrong")
    uid = str(current_user.id)
    today = now_utc().isoformat()
    active = await db.bookings.find({
        "$or": [{"guest_id": uid}, {"host_id": uid}],
        "status": {"$in": ["pending", "confirmed"]},
    }).to_list(1000)
    upcoming = [b for b in active if (_to_utc(b.get("check_out")) or now_utc()) > now_utc()]
    if upcoming:
        raise HTTPException(status_code=400, detail=f"You have {len(upcoming)} upcoming booking(s). Cancel them first.")
    await db.properties.update_many({"host_id": uid}, {"$set": {"is_approved": False, "unlisted_reason": "host_deleted"}})
    await db.wishlists.delete_many({"user_id": uid})
    await db.notifications.delete_many({"user_id": uid})
    await db.users.update_one({"_id": user["_id"]}, {"$set": {
        "email": f"deleted-{uid}@deleted.gobnb",
        "name": "Deleted user",
        "phone": None,
        "avatar_url": None,
        "password": None,
        "is_active": False,
        "deleted": True,
        "deleted_at": today,
    }})
    return {"message": "Your account has been deleted"}


# --------------------------------------------------------- host: earnings

def _paid_statuses():
    return {"$in": ["paid", "partially_refunded"]}


def payout_amount(b: dict) -> float:
    """What the host gets for a booking, after commission and any partial refund."""
    subtotal = b.get("subtotal") or b.get("total_price", 0) or 0
    commission_pct = b.get("commission_pct")
    if commission_pct is None:
        commission_pct = (b.get("host_commission", 0) / subtotal * 100) if subtotal and b.get("host_commission") is not None else 15
    if b.get("payment_status") == "partially_refunded":
        # Service fee is never refunded on a partial refund, so the refund comes out of the stay price.
        kept = max(0.0, subtotal - (b.get("refund_amount") or 0))
        return money(kept * (1 - commission_pct / 100))
    return money(b.get("host_payout") if b.get("host_payout") is not None else subtotal * (1 - commission_pct / 100))


def payout_status(b: dict, now=None) -> str:
    """paid_out (sent), scheduled (automatic Route payout), due (guest has checked in), or upcoming."""
    if b.get("payout_status") == "paid":
        return "paid_out"
    if b.get("payout_status") == "scheduled":
        return "scheduled"  # automatic Razorpay Route payout, released after check-in
    now = now or now_utc()
    ci = _to_utc(b.get("check_in"))
    return "due" if ci and ci <= now else "upcoming"


@router.get("/host/earnings")
async def host_earnings(current_user: User = Depends(get_current_user)):
    if current_user.role not in ("host", "super_admin"):
        raise HTTPException(status_code=403, detail="Host access required")
    uid = str(current_user.id)
    rows = await db.bookings.find({"host_id": uid, "status": {"$in": ["confirmed", "completed"]},
                                   "payment_status": {"$nin": ["unpaid", "refunded"]}}).to_list(5000)
    now = now_utc()
    months = {}
    items = []
    total = upcoming = paid_out = 0.0
    for b in rows:
        b = await _ensure_breakdown(b)
        payout = payout_amount(b)
        ci = _to_utc(b.get("check_in")) or now
        key = ci.strftime("%Y-%m")
        months[key] = months.get(key, 0) + payout
        total += payout
        pstatus = payout_status(b, now)
        if pstatus == "paid_out":
            paid_out += payout
        else:
            upcoming += payout
        prop = await db.properties.find_one(prop_query(str(b.get("property_id"))))
        items.append({
            "booking_id": str(b["_id"]),
            "property_name": (prop or {}).get("title", "Property"),
            "check_in": ci.isoformat(),
            "nights": b.get("nights"),
            "guest_paid": b.get("total_price"),
            "subtotal": b.get("subtotal"),
            "commission": b.get("host_commission"),
            "payout": payout,
            "status": pstatus,
            "payout_reference": b.get("payout_reference"),
            "payout_method": b.get("payout_method") or "manual",
            "auto_release_at": b.get("payout_release_at"),
        })
    items.sort(key=lambda x: x["check_in"], reverse=True)
    trend = []
    for i in range(11, -1, -1):
        y, m = now.year, now.month - i
        while m <= 0:
            m += 12
            y -= 1
        k = f"{y}-{m:02d}"
        trend.append({"month": datetime(y, m, 1).strftime("%b %Y"), "earnings": money(months.get(k, 0))})
    this_month = months.get(now.strftime("%Y-%m"), 0)
    lm_y, lm_m = (now.year, now.month - 1) if now.month > 1 else (now.year - 1, 12)
    last_month = months.get(f"{lm_y}-{lm_m:02d}", 0)
    change = round((this_month - last_month) / last_month * 100, 1) if last_month else None
    return {
        "commission_percent": (await get_pay_settings()).commission_pct,
        "total_earnings": money(total),
        "paid_out": money(paid_out),
        "upcoming": money(upcoming),
        "this_month": money(this_month),
        "last_month": money(last_month),
        "change_percent": change,
        "trend": trend,
        "items": items[:200],
    }


@router.get("/host/stats")
async def host_stats(current_user: User = Depends(get_current_user)):
    if current_user.role not in ("host", "super_admin"):
        raise HTTPException(status_code=403, detail="Host access required")
    uid = str(current_user.id)
    now = now_utc()
    total_properties = await db.properties.count_documents({"host_id": uid})
    active_properties = await db.properties.count_documents({"host_id": uid, "is_approved": True})
    bookings = await db.bookings.find({"host_id": uid}).to_list(5000)
    current_guests = today_checkins = today_checkouts = upcoming_checkins = pending = 0
    for b in bookings:
        ci, co = _to_utc(b.get("check_in")), _to_utc(b.get("check_out"))
        if b.get("status") == "pending" and b.get("payment_status") == "paid":
            pending += 1
        if b.get("status") != "confirmed" or not ci or not co:
            continue
        if ci <= now < co:
            current_guests += 1
        if ci.date() == now.date():
            today_checkins += 1
        if co.date() == now.date():
            today_checkouts += 1
        if now < ci <= now + timedelta(days=7):
            upcoming_checkins += 1
    earnings = await host_earnings(current_user)
    per_prop = {}
    for b in bookings:
        if b.get("status") in ("confirmed", "completed"):
            per_prop[str(b.get("property_id"))] = per_prop.get(str(b.get("property_id")), 0) + 1
    bookings_per_property = []
    for pid, n in sorted(per_prop.items(), key=lambda x: -x[1])[:6]:
        p = await db.properties.find_one(prop_query(pid))
        bookings_per_property.append({"property": (p or {}).get("title", "Property"), "bookings": n})
    recent = await db.notifications.find({"user_id": uid}, {"_id": 0}).sort("created_at", -1).limit(5).to_list(5)
    unread_messages = await db.messages.count_documents({"receiver_id": uid, "is_read": False})
    convs = await db.conversations.find({"host_id": uid}, {"id": 1}).to_list(1000)
    if convs:
        unread_messages += await db.messages.count_documents({
            "conversation_id": {"$in": [c["id"] for c in convs if c.get("id")]},
            "sender_id": {"$ne": uid}, "is_read": False})
    return {
        "hostName": current_user.name,
        "totalProperties": total_properties,
        "activeProperties": active_properties,
        "pendingRequests": pending,
        "todayBookings": today_checkins,
        "todayCheckouts": today_checkouts,
        "upcomingCheckins": upcoming_checkins,
        "currentGuests": current_guests,
        "unreadMessages": unread_messages,
        "monthlyEarnings": earnings["this_month"],
        "lastMonthEarnings": earnings["last_month"],
        "earningsChangePercent": earnings["change_percent"],
        "pendingPayouts": earnings["upcoming"],
        "totalEarnings": earnings["total_earnings"],
        "earningsTrend": earnings["trend"][-6:],
        "bookingsPerProperty": bookings_per_property,
        "recentActivity": [{"title": r["title"], "description": r["body"], "time": r["created_at"]} for r in recent],
    }


# ------------------------------------------------------------ admin refunds

@router.get("/admin/refunds")
async def admin_refunds(current_user: User = Depends(get_current_user)):
    require_perm(current_user, "payouts")
    rows = await db.refunds.find({"status": {"$ne": "not_required"}}, {"_id": 0}).sort("created_at", -1).to_list(500)
    for r in rows:
        g = await db.users.find_one({"_id": oid(r.get("guest_id"))})
        r["guest_name"] = (g or {}).get("name", "Unknown")
        r["guest_email"] = (g or {}).get("email", "")
        r["policy_type"] = r.get("policy_type") or ""
        # admin page shows processed refunds as approved, failed ones as pending (retry)
        r["status"] = {"processed": "approved", "failed": "pending", "no_refund": "rejected"}.get(r["status"], r["status"])
    return rows


@router.post("/admin/refunds/{refund_id}/approve")
async def admin_retry_refund(refund_id: str, current_user: User = Depends(get_current_user)):
    """Retry a refund that failed at the payment provider."""
    require_perm(current_user, "payouts")
    r = await db.refunds.find_one({"id": refund_id})
    if not r:
        raise HTTPException(status_code=404, detail="Refund not found")
    if r["status"] == "processed":
        return {"message": "Refund already processed"}
    booking = await find_booking(r["booking_id"])
    await db.refunds.delete_one({"id": refund_id})
    new = await refund_booking(booking, r["refund_amount"], r.get("reason", ""), str(current_user.id))
    return {"message": f"Refund {new['status']}", "refund": new}


@router.post("/admin/refunds/{refund_id}/reject")
async def admin_reject_refund(refund_id: str, current_user: User = Depends(get_current_user)):
    require_perm(current_user, "payouts")
    await db.refunds.update_one({"id": refund_id, "status": "failed"}, {"$set": {"status": "no_refund"}})
    return {"message": "Refund closed"}


# ------------------------------------------------ admin: payment settings

class PaymentSettingsIn(BaseModel):
    razorpay_key_id: Optional[str] = None
    razorpay_key_secret: Optional[str] = None      # empty/None = keep the saved one
    razorpay_webhook_secret: Optional[str] = None  # empty/None = keep the saved one
    allow_demo: Optional[bool] = None
    guest_service_fee_percent: Optional[float] = Field(default=None, ge=0, le=50)
    host_commission_percent: Optional[float] = Field(default=None, ge=0, le=50)
    clear_keys: bool = False


def _mask(v: str) -> str:
    return ("•" * 8 + v[-4:]) if v else ""


async def _settings_view(request: Optional[Request] = None) -> dict:
    ps = await get_pay_settings()
    base = PUBLIC_API_URL or (str(request.base_url).rstrip("/") if request else "")
    return {
        "mode": ps.mode,
        "razorpay_key_id": ps.key_id,
        "razorpay_key_secret_masked": _mask(ps.key_secret),
        "razorpay_webhook_secret_masked": _mask(ps.webhook_secret),
        "allow_demo": ps.allow_demo,
        "guest_service_fee_percent": ps.fee_pct,
        "host_commission_percent": ps.commission_pct,
        "webhook_url": f"{base}/api/payments/webhook",
    }


@router.get("/admin/settings/payments")
async def admin_get_payment_settings(request: Request, current_user: User = Depends(get_current_user)):
    if current_user.role != "super_admin":
        raise HTTPException(status_code=403, detail="Super Admin access required")
    return await _settings_view(request)


@router.put("/admin/settings/payments")
async def admin_save_payment_settings(data: PaymentSettingsIn, request: Request, current_user: User = Depends(get_current_user)):
    if current_user.role != "super_admin":
        raise HTTPException(status_code=403, detail="Super Admin access required")
    upd: dict = {"updated_at": now_utc().isoformat(), "updated_by": str(current_user.id)}
    if data.clear_keys:
        upd.update(razorpay_key_id="", razorpay_key_secret="", razorpay_webhook_secret="")
    else:
        if data.razorpay_key_id is not None:
            kid = data.razorpay_key_id.strip()
            if kid and not kid.startswith(("rzp_test_", "rzp_live_")):
                raise HTTPException(status_code=400, detail="Key ID should start with rzp_test_ or rzp_live_")
            upd["razorpay_key_id"] = kid
        if data.razorpay_key_secret:
            upd["razorpay_key_secret"] = _encrypt(data.razorpay_key_secret.strip())
        if data.razorpay_webhook_secret:
            upd["razorpay_webhook_secret"] = _encrypt(data.razorpay_webhook_secret.strip())
    for k in ("allow_demo", "guest_service_fee_percent", "host_commission_percent"):
        v = getattr(data, k)
        if v is not None:
            upd[k] = v
    await db.settings.update_one({"_id": "payments"}, {"$set": upd}, upsert=True)
    return await _settings_view(request)


@router.post("/admin/settings/payments/test")
async def admin_test_payment_settings(current_user: User = Depends(get_current_user)):
    """Checks the saved Razorpay keys by calling Razorpay."""
    if current_user.role != "super_admin":
        raise HTTPException(status_code=403, detail="Super Admin access required")
    ps = await get_pay_settings()
    if not ps.live:
        return {"ok": False, "message": "No Razorpay keys saved yet"}
    async with httpx.AsyncClient(timeout=15, auth=(ps.key_id, ps.key_secret)) as c:
        try:
            r = await c.get("https://api.razorpay.com/v1/orders", params={"count": 1})
        except Exception as e:
            return {"ok": False, "message": f"Could not reach Razorpay: {e.__class__.__name__}"}
    if r.status_code == 200:
        return {"ok": True, "message": f"Connected to Razorpay ({ps.mode} mode)"}
    if r.status_code == 401:
        return {"ok": False, "message": "Razorpay rejected these keys. Check Key ID and Key Secret."}
    return {"ok": False, "message": f"Razorpay answered {r.status_code}"}


# ------------------------------------------------ host: payout bank details

class PayoutDetailsIn(BaseModel):
    account_holder: str = Field(min_length=2, max_length=100)
    account_number: Optional[str] = Field(default=None, max_length=20)   # empty = keep saved
    ifsc: Optional[str] = Field(default=None, max_length=11)
    upi_id: Optional[str] = Field(default=None, max_length=60)
    pan: Optional[str] = Field(default=None, max_length=10)


@router.get("/host/payout-details")
async def get_payout_details(current_user: User = Depends(get_current_user)):
    if current_user.role not in ("host", "super_admin"):
        raise HTTPException(status_code=403, detail="Host access required")
    u = await db.users.find_one({"_id": oid(current_user.id)}, {"payout_details": 1})
    d = (u or {}).get("payout_details") or {}
    acct = _decrypt(d.get("account_number_enc", "")) if d.get("account_number_enc") else ""
    return {
        "account_holder": d.get("account_holder", ""),
        "account_number_masked": ("XXXX" + acct[-4:]) if acct else "",
        "ifsc": d.get("ifsc", ""),
        "upi_id": d.get("upi_id", ""),
        "pan": d.get("pan", ""),
        "complete": bool(d.get("account_holder") and ((acct and d.get("ifsc")) or d.get("upi_id"))),
    }


@router.put("/host/payout-details")
async def save_payout_details(data: PayoutDetailsIn, current_user: User = Depends(get_current_user)):
    import re as _re
    if current_user.role not in ("host", "super_admin"):
        raise HTTPException(status_code=403, detail="Host access required")
    upd = {"payout_details.account_holder": data.account_holder.strip()}
    if data.account_number:
        num = data.account_number.replace(" ", "")
        if not _re.fullmatch(r"\d{9,18}", num):
            raise HTTPException(status_code=400, detail="Account number should be 9 to 18 digits")
        upd["payout_details.account_number_enc"] = _encrypt(num)
    if data.ifsc is not None:
        ifsc = data.ifsc.strip().upper()
        if ifsc and not _re.fullmatch(r"[A-Z]{4}0[A-Z0-9]{6}", ifsc):
            raise HTTPException(status_code=400, detail="IFSC looks wrong (example: HDFC0001234)")
        upd["payout_details.ifsc"] = ifsc
    if data.upi_id is not None:
        upi = data.upi_id.strip()
        if upi and not _re.fullmatch(r"[\w.\-]{2,}@[a-zA-Z]{2,}", upi):
            raise HTTPException(status_code=400, detail="UPI ID looks wrong (example: name@okhdfcbank)")
        upd["payout_details.upi_id"] = upi
    if data.pan is not None:
        pan = data.pan.strip().upper()
        if pan and not _re.fullmatch(r"[A-Z]{5}\d{4}[A-Z]", pan):
            raise HTTPException(status_code=400, detail="PAN looks wrong (example: ABCDE1234F)")
        upd["payout_details.pan"] = pan
    await db.users.update_one({"_id": oid(current_user.id)}, {"$set": upd})
    return await get_payout_details(current_user)


@router.get("/bookings/{booking_id}/arrival-guide")
async def arrival_guide(booking_id: str, current_user: User = Depends(get_current_user)):
    """Check-in instructions, WiFi etc. for a guest with a confirmed booking."""
    from server import ARRIVAL_FIELDS
    booking = await find_booking(booking_id)
    if not booking or booking.get("guest_id") != str(current_user.id):
        raise HTTPException(status_code=404, detail="Booking not found")
    if booking.get("status") not in ("confirmed", "completed"):
        raise HTTPException(status_code=403, detail="The arrival guide is shared once the host confirms your booking")
    prop = await db.properties.find_one(prop_query(str(booking.get("property_id"))))
    host = await db.users.find_one({"_id": oid(booking.get("host_id"))})
    guide = {k: (prop or {}).get(k) for k in ARRIVAL_FIELDS}
    guide.update({
        "check_in_time": (prop or {}).get("check_in_time"),
        "check_out_time": (prop or {}).get("check_out_time"),
        "address": (prop or {}).get("location"),
        "host_name": (host or {}).get("name"),
        "host_phone": (host or {}).get("phone"),
        "house_rules": {k: (prop or {}).get(k) for k in ("pets_allowed", "smoking_allowed", "parties_allowed")},
        "custom_rules": (prop or {}).get("custom_rules") or [],
    })
    return guide


# ----------------------------------------------- admin: payouts and dashboard

def _require_super(user: User):
    if user.role != "super_admin":
        raise HTTPException(status_code=403, detail="Admin access required")


async def _payable_bookings(query: Optional[dict] = None) -> list:
    q = {"status": {"$in": ["confirmed", "completed"]}, "payment_status": _paid_statuses()}
    q.update(query or {})
    return await db.bookings.find(q).sort("check_in", -1).to_list(5000)


@router.get("/admin/payouts")
async def admin_payouts(current_user: User = Depends(get_current_user)):
    """One payout per paid stay. It becomes due once the guest checks in; the admin sends the
    money by bank/UPI and marks it paid with the transfer reference."""
    require_perm(current_user, "payouts")
    now = now_utc()
    hosts = {}
    out = []
    for b in await _payable_bookings():
        hid = b.get("host_id")
        if hid not in hosts:
            hosts[hid] = await db.users.find_one({"_id": oid(hid)}, {"name": 1, "email": 1, "payout_details": 1}) or {}
        h = hosts[hid]
        d = h.get("payout_details") or {}
        acct = _decrypt(d["account_number_enc"]) if d.get("account_number_enc") else ""
        prop = await db.properties.find_one(prop_query(str(b.get("property_id"))), {"title": 1})
        subtotal = b.get("subtotal") or b.get("total_price", 0)
        net = payout_amount(b)
        out.append({
            "id": str(b["_id"]),
            "booking_id": str(b["_id"]),
            "property_name": (prop or {}).get("title", "Property"),
            "host_name": h.get("name", "Unknown"),
            "host_email": h.get("email", ""),
            "booking_amount": money(subtotal),
            "commission": money(subtotal - net) if b.get("payment_status") != "partially_refunded" else b.get("host_commission"),
            "net_amount": net,
            "check_in": b.get("check_in"),
            "checkout_date": b.get("check_out"),
            "payment_status": b.get("payment_status"),
            "status": {"paid_out": "completed", "due": "pending", "upcoming": "upcoming", "scheduled": "scheduled"}[payout_status(b, now)],
            "payout_method": b.get("payout_method") or "manual",
            "auto_release_at": b.get("payout_release_at"),
            "auto_error": b.get("payout_auto_error"),
            "route_transfer_id": b.get("route_transfer_id"),
            "reference": b.get("payout_reference"),
            "paid_at": b.get("payout_at"),
            "bank": {
                "account_holder": d.get("account_holder", ""),
                "account_number": acct,
                "ifsc": d.get("ifsc", ""),
                "upi_id": d.get("upi_id", ""),
            } if (acct or d.get("upi_id")) else None,
        })
    return out


class MarkPaidIn(BaseModel):
    reference: str = Field(min_length=3, max_length=60)


@router.post("/admin/payouts/{booking_id}/mark-paid")
async def admin_mark_payout_paid(booking_id: str, data: MarkPaidIn, current_user: User = Depends(get_current_user)):
    require_perm(current_user, "payouts")
    b = await find_booking(booking_id)
    if not b or b.get("status") not in ("confirmed", "completed") or b.get("payment_status") not in ("paid", "partially_refunded"):
        raise HTTPException(status_code=404, detail="No payable booking found")
    if b.get("payout_status") == "paid":
        raise HTTPException(status_code=400, detail="This payout is already marked as paid")
    if b.get("payout_status") == "scheduled":
        raise HTTPException(status_code=400, detail="This payout is already being sent automatically by Razorpay")
    amount = payout_amount(b)
    await db.bookings.update_one(booking_key(b), {"$set": {
        "payout_status": "paid", "payout_reference": data.reference.strip(),
        "payout_at": now_utc().isoformat(), "payout_amount": amount, "payout_by": str(current_user.id)}})
    await notify(b.get("host_id"), "payout", "Payout sent",
                 f"₹{amount:,.0f} has been sent to your account. Reference: {data.reference.strip()}",
                 "/host/dashboard?tab=earnings")
    return {"message": "Payout marked as paid", "amount": amount}


@router.get("/admin/wallet-stats")
async def admin_wallet_stats(current_user: User = Depends(get_current_user)):
    require_perm(current_user, "payouts")
    now = now_utc()
    rows = await _payable_bookings()
    commission = fees = pending = completed = 0.0
    for b in rows:
        net = payout_amount(b)
        kept_by_guest = (b.get("total_price") or 0) - (b.get("refund_amount") or 0)
        commission += kept_by_guest - net
        fees += b.get("service_fee") or 0
        if payout_status(b, now) == "paid_out":
            completed += net
        else:
            pending += net
    refunded = 0.0
    async for r in db.refunds.find({"status": "processed"}, {"refund_amount": 1}):
        refunded += r.get("refund_amount", 0)
    return {
        "totalBalance": money(commission),       # platform's share: service fees + commission
        "totalCommission": money(commission),
        "serviceFees": money(fees),
        "pendingPayouts": money(pending),
        "completedPayouts": money(completed),
        "refunded": money(refunded),
    }


@router.get("/admin/stats")
async def admin_stats(current_user: User = Depends(get_current_user)):
    require_perm(current_user, "reports")
    now = now_utc()
    ps = await get_pay_settings()
    paid = await _payable_bookings()
    platform = host_earn = pending_amt = 0.0
    pending_n = 0
    city_rev = {}
    for b in paid:
        net = payout_amount(b)
        kept = (b.get("total_price") or 0) - (b.get("refund_amount") or 0)
        platform += kept - net
        host_earn += net
        if payout_status(b, now) == "due":
            pending_amt += net
            pending_n += 1
        prop = await db.properties.find_one(prop_query(str(b.get("property_id"))), {"location": 1})
        city = ((prop or {}).get("location") or "Other").split(",")[0].strip() or "Other"
        city_rev[city] = city_rev.get(city, 0) + kept
    week = []
    for i in range(6, -1, -1):
        day = (now - timedelta(days=i)).date()
        start = datetime(day.year, day.month, day.day, tzinfo=timezone.utc)
        n = await db.bookings.count_documents({"created_at": {"$gte": start.isoformat(), "$lt": (start + timedelta(days=1)).isoformat()}})
        n += await db.bookings.count_documents({"created_at": {"$gte": start, "$lt": start + timedelta(days=1)}})
        week.append({"date": start.strftime("%a"), "bookings": n})
    refunds = await db.refunds.find({"status": "processed"}, {"refund_amount": 1}).to_list(5000)
    types = await db.properties.aggregate([{"$group": {"_id": "$property_type", "count": {"$sum": 1}}}]).to_list(100)
    return {
        "totalProperties": await db.properties.count_documents({}),
        "pendingProperties": await db.properties.count_documents({"is_approved": False, "is_rejected": {"$ne": True}}),
        "totalHosts": await db.users.count_documents({"role": "host"}),
        "verifiedHosts": await db.users.count_documents({"role": "host", "is_active": {"$ne": False}}),
        "totalGuests": await db.users.count_documents({"role": "guest"}),
        "totalBookings": await db.bookings.count_documents({}),
        "pendingBookings": await db.bookings.count_documents({"status": "pending", "payment_status": "paid"}),
        "thisWeekBookings": sum(d["bookings"] for d in week),
        "platformRevenue": money(platform),
        "hostEarnings": money(host_earn),
        "pendingPayouts": money(pending_amt),
        "pendingPayoutCount": pending_n,
        "refundsProcessed": money(sum(r.get("refund_amount", 0) for r in refunds)),
        "refundCount": len(refunds),
        "commissionRate": ps.commission_pct,
        "bookingsOverTime": week,
        "revenueByCity": sorted([{"city": c, "revenue": money(v)} for c, v in city_rev.items()], key=lambda x: -x["revenue"])[:6],
        "propertyTypeDistribution": [{"name": t["_id"] or "Other", "value": t["count"]} for t in types],
    }
