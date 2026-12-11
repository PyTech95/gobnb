"""Email for GoBnB: SMTP settings saved by the Super Admin, branded HTML emails, and a sent-mail log.

Admin > System Settings > Email: SMTP host, port, user, password (stored encrypted), sender name/address.
Works with Gmail (app password), Brevo, Zoho, Hostinger mail or any SMTP service.
Env vars SMTP_HOST / SMTP_PORT / SMTP_USER / SMTP_PASSWORD / EMAIL_FROM still work as a fallback.
Every email is written to `email_log` so the admin can see what went out (or why it did not).
"""
import asyncio
import html
import os
import smtplib
import ssl
import uuid
from datetime import datetime, timezone
from email.message import EmailMessage
from email.utils import formataddr
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from server import User, db, get_current_user, logger

router = APIRouter(prefix="/api")

BRAND = "#e8752a"


def _now():
    return datetime.now(timezone.utc)


async def get_email_settings() -> dict:
    from features import _decrypt
    row = await db.settings.find_one({"_id": "email"}) or {}
    host = row.get("smtp_host") or os.environ.get("SMTP_HOST", "")
    user = row.get("smtp_user") if row.get("smtp_host") else os.environ.get("SMTP_USER", "")
    pw = _decrypt(row.get("smtp_password", "")) if row.get("smtp_host") else os.environ.get("SMTP_PASSWORD", "")
    port = int(row.get("smtp_port") or os.environ.get("SMTP_PORT", "587") or 587)
    from_email = row.get("from_email") or os.environ.get("EMAIL_FROM", "") or user or "no-reply@gobnb.co.in"
    return {"host": host, "port": port, "user": user or "", "password": pw or "", "from_email": from_email,
            "from_name": row.get("from_name") or "GoBnB", "enabled": row.get("enabled", True) and bool(host)}


def render_html(subject: str, text: str, button: Optional[tuple] = None) -> str:
    """Simple branded email: header, paragraphs (lines starting with '• ' become a details box), one button."""
    parts, details = [], []

    def flush():
        if details:
            rows = "".join(f'<tr><td style="padding:4px 0;color:#57534e;font-size:14px">{html.escape(d)}</td></tr>' for d in details)
            parts.append(f'<table width="100%" style="background:#fafaf9;border:1px solid #e7e5e4;border-radius:12px;padding:12px 16px;margin:12px 0">{rows}</table>')
            details.clear()

    for line in (text or "").split("\n"):
        if line.startswith("• "):
            details.append(line[2:])
            continue
        flush()
        if line.strip():
            parts.append(f'<p style="margin:0 0 12px;color:#292524;font-size:15px;line-height:1.55">{html.escape(line)}</p>')
    flush()
    btn = ""
    if button:
        label, url = button
        btn = (f'<p style="margin:20px 0 4px"><a href="{html.escape(url)}" style="background:{BRAND};color:#fff;text-decoration:none;'
               f'padding:12px 22px;border-radius:10px;font-weight:600;font-size:15px;display:inline-block">{html.escape(label)}</a></p>')
    return f"""<!doctype html><html><body style="margin:0;background:#f5f5f4;font-family:Arial,Helvetica,sans-serif">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5f4;padding:24px 12px"><tr><td align="center">
<table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden">
<tr><td style="background:{BRAND};padding:18px 24px;color:#fff;font-size:22px;font-weight:700">GoBnB</td></tr>
<tr><td style="padding:24px">
<h1 style="margin:0 0 14px;font-size:20px;color:#1c1917">{html.escape(subject)}</h1>
{''.join(parts)}{btn}
</td></tr>
<tr><td style="padding:16px 24px;border-top:1px solid #e7e5e4;color:#a8a29e;font-size:12px">
GoBnB · Stays across India · Need help? Open the Help chat on gobnb.co.in</td></tr>
</table></td></tr></table></body></html>"""


def _send_sync(s: dict, to: str, subject: str, text: str, html_body: str):
    msg = EmailMessage()
    msg["From"] = formataddr((s["from_name"], s["from_email"]))
    msg["To"] = to
    msg["Subject"] = subject
    msg.set_content(text)
    msg.add_alternative(html_body, subtype="html")
    ctx = ssl.create_default_context()
    if s["port"] == 465:
        with smtplib.SMTP_SSL(s["host"], s["port"], timeout=20, context=ctx) as c:
            if s["user"]:
                c.login(s["user"], s["password"])
            c.send_message(msg)
    else:
        with smtplib.SMTP(s["host"], s["port"], timeout=20) as c:
            c.starttls(context=ctx)
            if s["user"]:
                c.login(s["user"], s["password"])
            c.send_message(msg)


async def send_mail(to: Optional[str], subject: str, text: str, button: Optional[tuple] = None,
                    kind: str = "general", raise_errors: bool = False) -> str:
    """Send one email. Returns 'sent', 'not_configured', 'skipped' or 'failed'. Never raises unless asked."""
    if not to or to.endswith("@phone.gobnb.co.in") or "@" not in to:
        return "skipped"
    s = await get_email_settings()
    status, error = "sent", None
    if not s["enabled"]:
        status = "not_configured"
        logger.info(f"[email not configured] to={to} subject={subject!r}")
    else:
        try:
            await asyncio.to_thread(_send_sync, s, to, subject, text, render_html(subject, text, button))
        except Exception as e:  # noqa: BLE001
            status, error = "failed", str(e)[:300]
            logger.error(f"Email to {to} failed: {e}")
    try:
        await db.email_log.insert_one({"id": str(uuid.uuid4()), "to": to, "subject": subject, "kind": kind,
                                       "status": status, "error": error, "created_at": _now()})
    except Exception:
        pass
    if raise_errors and status == "failed":
        raise HTTPException(status_code=400, detail=f"Could not send: {error}")
    return status


# ------------------------------------------------------------------ ready-made emails

def _d(v) -> str:
    try:
        if isinstance(v, str):
            v = datetime.fromisoformat(v.replace("Z", "+00:00"))
        return v.strftime("%a, %d %b %Y")
    except Exception:
        return str(v or "")[:10]


def _inr(v) -> str:
    try:
        return "₹" + f"{round(float(v)):,}"
    except Exception:
        return "-"


async def welcome_email(user: dict):
    from features import PUBLIC_WEB_URL
    first = (user.get("name") or "there").split(" ")[0]
    if user.get("role") == "host":
        text = (f"Namaste {first}, welcome to GoBnB!\n"
                "Your host account is ready. Listing is free and GoBnB charges 0% commission, so you keep 100% of your room price.\n"
                "• Step 1: Import your listing from Airbnb / MakeMyTrip or add it in a few minutes\n"
                "• Step 2: Upload your ID and property documents for verification\n"
                "• Step 3: Connect your calendar so you never get double bookings\n"
                "Need help? Open the Help chat any time.")
        button = ("List your property", f"{PUBLIC_WEB_URL}/host/dashboard?list=1")
    else:
        text = (f"Namaste {first}, welcome to GoBnB!\n"
                "Your account is ready. Find verified homestays, villas and resorts across India, pay with UPI or card, "
                "and chat with us any time from the Help button.")
        button = ("Explore stays", PUBLIC_WEB_URL)
    await send_mail(user.get("email"), "Welcome to GoBnB", text, button, kind="welcome")


async def booking_details(booking: dict) -> tuple:
    from features import prop_query
    prop = await db.properties.find_one(prop_query(str(booking.get("property_id")))) or {}
    guest = await db.users.find_one({"_id": _oid(booking.get("guest_id"))}) or {}
    host = await db.users.find_one({"_id": _oid(booking.get("host_id"))}) or {}
    ref = str(booking.get("_id") or booking.get("id") or "")[-8:].upper()
    lines = [f"• Stay: {prop.get('title', 'Your stay')}",
             f"• Where: {prop.get('location', '')}",
             f"• Check-in: {_d(booking.get('check_in'))} (from {prop.get('check_in_time') or '14:00'})",
             f"• Check-out: {_d(booking.get('check_out'))} (by {prop.get('check_out_time') or '11:00'})",
             f"• Guests: {booking.get('guests') or 1} · Nights: {booking.get('nights') or ''}",
             f"• Booking ID: {ref}"]
    return prop, guest, host, ref, "\n".join(lines)


def _oid(v):
    from bson import ObjectId
    try:
        return ObjectId(str(v))
    except Exception:
        return v


async def booking_paid_emails(booking: dict, confirmed: bool):
    """Receipt to the guest and a heads-up to the host after payment."""
    from features import PUBLIC_WEB_URL
    prop, guest, host, ref, details = await booking_details(booking)
    paid = f"• Amount paid: {_inr(booking.get('total_price'))}"
    if confirmed:
        g_sub = f"Booking confirmed: {prop.get('title', 'your stay')}"
        g_text = (f"Hi {(guest.get('name') or '').split(' ')[0] or 'there'}, your booking is confirmed!\n{details}\n{paid}\n"
                  "The host's arrival details are in your trip page. Have a great stay!")
    else:
        g_sub = f"Booking request sent: {prop.get('title', 'your stay')}"
        g_text = (f"Hi {(guest.get('name') or '').split(' ')[0] or 'there'}, we received your payment and sent your request to the host.\n"
                  f"{details}\n{paid}\nThe host will reply within 24 hours. If they decline, you get a full refund.")
    await send_mail(guest.get("email"), g_sub, g_text, ("View my trip", f"{PUBLIC_WEB_URL}/dashboard"), kind="booking_guest")
    payout = booking.get("host_payout") or booking.get("subtotal")
    h_sub = f"{'New booking' if confirmed else 'New booking request'}: {prop.get('title', 'your property')}"
    h_text = (f"{guest.get('name') or 'A guest'} has paid for {prop.get('title', 'your property')}.\n{details}\n"
              f"• Your payout: {_inr(payout)} (0% commission)\n"
              + ("The booking is confirmed (Instant Book)." if confirmed else "Please accept or decline within 24 hours."))
    await send_mail(host.get("email"), h_sub, h_text, ("Open host dashboard", f"{PUBLIC_WEB_URL}/host/dashboard?tab=reservations"),
                    kind="booking_host")


async def booking_status_email(booking: dict, status: str, note: str = ""):
    """Guest email when the host accepts or declines a request."""
    from features import PUBLIC_WEB_URL
    prop, guest, host, ref, details = await booking_details(booking)
    if status == "confirmed":
        sub, text = (f"Booking confirmed: {prop.get('title', 'your stay')}",
                     f"Good news! The host accepted your request.\n{details}\nSee arrival details on your trip page.")
    else:
        sub, text = (f"Booking request declined: {prop.get('title', 'your stay')}",
                     f"Sorry, the host could not accept your request.\n{details}\n{note or 'Your payment will be refunded in full.'}")
    await send_mail(guest.get("email"), sub, text, ("View my trips", f"{PUBLIC_WEB_URL}/dashboard"), kind="booking_status")


# ------------------------------------------------------------------ admin

class EmailSettingsIn(BaseModel):
    smtp_host: Optional[str] = Field(default=None, max_length=200)
    smtp_port: Optional[int] = None
    smtp_user: Optional[str] = Field(default=None, max_length=200)
    smtp_password: Optional[str] = Field(default=None, max_length=500)  # empty = keep saved one
    from_email: Optional[str] = Field(default=None, max_length=200)
    from_name: Optional[str] = Field(default=None, max_length=80)
    enabled: Optional[bool] = None


def _need_super(u: User):
    if u.role != "super_admin":
        raise HTTPException(status_code=403, detail="Super Admin access required")


async def _view():
    from features import _mask
    s = await get_email_settings()
    row = await db.settings.find_one({"_id": "email"}) or {}
    sent = await db.email_log.count_documents({"status": "sent"})
    return {"smtp_host": s["host"], "smtp_port": s["port"], "smtp_user": s["user"], "smtp_password_masked": _mask(s["password"]),
            "from_email": s["from_email"], "from_name": s["from_name"], "enabled": row.get("enabled", True),
            "ready": s["enabled"] and bool(s["password"] or not s["user"]), "sent_total": sent}


@router.get("/admin/settings/email")
async def get_email(current_user: User = Depends(get_current_user)):
    _need_super(current_user)
    return await _view()


@router.put("/admin/settings/email")
async def save_email(data: EmailSettingsIn, current_user: User = Depends(get_current_user)):
    from features import _encrypt
    _need_super(current_user)
    upd = {"updated_at": _now()}
    for k in ("smtp_host", "smtp_user", "from_email", "from_name"):
        v = getattr(data, k)
        if v is not None:
            upd[k] = v.strip()
    if data.smtp_port:
        upd["smtp_port"] = int(data.smtp_port)
    if data.smtp_password:
        upd["smtp_password"] = _encrypt(data.smtp_password.strip())
    if data.enabled is not None:
        upd["enabled"] = data.enabled
    await db.settings.update_one({"_id": "email"}, {"$set": upd}, upsert=True)
    return await _view()


class EmailTestIn(BaseModel):
    to: str = Field(max_length=200)


@router.post("/admin/settings/email/test")
async def test_email(data: EmailTestIn, current_user: User = Depends(get_current_user)):
    _need_super(current_user)
    status = await send_mail(data.to.strip(), "GoBnB test email",
                             "This is a test email from your GoBnB admin panel. If you can read this, emails are working.\n"
                             "• Welcome emails on sign-up\n• Booking receipts for guests and hosts\n• Review requests after checkout",
                             kind="test")
    if status == "sent":
        return {"ok": True, "message": f"Test email sent to {data.to}. Check the inbox (and spam folder)."}
    last = await db.email_log.find_one({"to": data.to.strip()}, sort=[("created_at", -1)]) or {}
    if status == "not_configured":
        return {"ok": False, "message": "Save the SMTP settings first."}
    return {"ok": False, "message": f"Could not send: {last.get('error') or status}"}


@router.get("/admin/email-log")
async def email_log(limit: int = 50, current_user: User = Depends(get_current_user)):
    _need_super(current_user)
    rows = await db.email_log.find({}, {"_id": 0}).sort("created_at", -1).limit(min(limit, 200)).to_list(200)
    return {"items": rows}
