"""Mobile OTP sign-in through MSG91 (SendOTP API v5).

The Super Admin saves the MSG91 Auth Key, the OTP template ID (DLT approved) and an on/off
switch in Admin > System Settings > SMS. The Auth Key is encrypted like the Razorpay secret.
We create the OTP ourselves, keep only its hash, and ask MSG91 to deliver it.
"""
import hashlib
import hmac
import re
import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional

import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from server import User, create_access_token, db, get_current_user, logger, SECRET_KEY
from features import _decrypt, _encrypt, _mask

router = APIRouter(prefix="/api")

MSG91_OTP_URL = "https://control.msg91.com/api/v5/otp"
OTP_TTL_MIN = 10
RESEND_GAP_SEC = 30
MAX_SENDS_PER_HOUR = 5
MAX_TRIES = 5


def now_utc():
    return datetime.now(timezone.utc)


def normalize_phone(raw: str) -> str:
    """Returns 91XXXXXXXXXX for an Indian mobile number, else raises 400."""
    d = re.sub(r"\D", "", raw or "")
    if len(d) == 12 and d.startswith("91"):
        d = d[2:]
    elif len(d) == 11 and d.startswith("0"):
        d = d[1:]
    if not re.fullmatch(r"[6-9]\d{9}", d):
        raise HTTPException(status_code=400, detail="Enter a valid 10-digit Indian mobile number")
    return "91" + d


def _hash(phone: str, code: str) -> str:
    return hmac.new(SECRET_KEY.encode(), f"{phone}:{code}".encode(), hashlib.sha256).hexdigest()


async def get_sms_settings() -> dict:
    row = await db.settings.find_one({"_id": "sms"}) or {}
    return {
        "enabled": bool(row.get("enabled")),
        "authkey": _decrypt(row.get("msg91_authkey", "")),
        "template_id": row.get("msg91_template_id", ""),
        # Demo OTP: until MSG91 is ready, the code is shown on screen instead of sent by SMS.
        "demo": row.get("demo_otp", True),
    }


def sms_ready(s: dict) -> bool:
    return bool(s["enabled"] and s["authkey"] and s["template_id"])


def demo_mode(s: dict) -> bool:
    return not sms_ready(s) and bool(s["demo"])


async def _send_via_msg91(s: dict, phone: str, code: str) -> None:
    async with httpx.AsyncClient(timeout=15) as c:
        try:
            r = await c.post(MSG91_OTP_URL, headers={"authkey": s["authkey"], "accept": "application/json"},
                             params={"template_id": s["template_id"], "mobile": phone, "otp": code,
                                     "otp_expiry": OTP_TTL_MIN})
        except Exception as e:
            logger.error(f"MSG91 unreachable: {e}")
            raise HTTPException(status_code=502, detail="Could not send the SMS. Please try again.")
    try:
        body = r.json()
    except Exception:
        body = {"message": r.text[:200]}
    if r.status_code != 200 or str(body.get("type", "")).lower() != "success":
        logger.error(f"MSG91 refused OTP send ({r.status_code}): {body}")
        raise HTTPException(status_code=502, detail="Could not send the SMS. Please try again later.")


async def find_user_by_phone(phone: str):
    user = await db.users.find_one({"phone_e164": phone})
    if user:
        return user
    # Older accounts saved the number as typed ("+91 98765 43210"): match its last 10 digits.
    pat = r"\D*".join(phone[2:]) + r"\D*$"
    for u in await db.users.find({"phone": {"$regex": pat}}).to_list(5):
        try:
            if normalize_phone(u.get("phone", "")) == phone:
                await db.users.update_one({"_id": u["_id"]}, {"$set": {"phone_e164": phone}})
                return u
        except HTTPException:
            pass
    return None


# ---------------------------------------------------------------- public

@router.get("/auth/otp/status")
async def otp_status():
    s = await get_sms_settings()
    return {"enabled": sms_ready(s) or demo_mode(s), "demo": demo_mode(s)}


class OtpSendIn(BaseModel):
    phone: str


@router.post("/auth/otp/send")
async def otp_send(data: OtpSendIn):
    s = await get_sms_settings()
    demo = demo_mode(s)
    if not (sms_ready(s) or demo):
        raise HTTPException(status_code=503, detail="Mobile OTP sign-in is not available yet")
    phone = normalize_phone(data.phone)
    now = now_utc()
    row = await db.otp_codes.find_one({"_id": phone}) or {}
    last = row.get("sent_at")
    if last and last.replace(tzinfo=timezone.utc) > now - timedelta(seconds=RESEND_GAP_SEC):
        raise HTTPException(status_code=429, detail="Please wait 30 seconds before asking for a new code")
    sends = [t for t in row.get("sends", []) if t.replace(tzinfo=timezone.utc) > now - timedelta(hours=1)]
    if len(sends) >= MAX_SENDS_PER_HOUR:
        raise HTTPException(status_code=429, detail="Too many codes requested. Try again in an hour.")
    code = f"{secrets.randbelow(1_000_000):06d}"
    existing = await find_user_by_phone(phone)
    if demo and existing and existing.get("role") in ("super_admin", "sub_admin", "admin"):
        raise HTTPException(status_code=403, detail="Admins sign in with email and password")
    if not demo:
        await _send_via_msg91(s, phone, code)
    await db.otp_codes.update_one({"_id": phone}, {"$set": {
        "hash": _hash(phone, code), "expires_at": now + timedelta(minutes=OTP_TTL_MIN),
        "tries": 0, "sent_at": now, "sends": sends + [now]}}, upsert=True)
    out = {"sent": True, "existing_user": existing is not None, "expires_in": OTP_TTL_MIN * 60}
    if demo:
        out["demo_code"] = code  # demo mode only: shown on screen, no SMS is sent
    return out


class OtpVerifyIn(BaseModel):
    phone: str
    otp: str
    name: Optional[str] = Field(default=None, max_length=80)
    email: Optional[str] = Field(default=None, max_length=120)
    role: str = "guest"


@router.post("/auth/otp/verify")
async def otp_verify(data: OtpVerifyIn):
    phone = normalize_phone(data.phone)
    row = await db.otp_codes.find_one({"_id": phone})
    if not row or row["expires_at"].replace(tzinfo=timezone.utc) < now_utc():
        raise HTTPException(status_code=400, detail="Code expired. Please ask for a new one.")
    if row.get("tries", 0) >= MAX_TRIES:
        raise HTTPException(status_code=429, detail="Too many wrong codes. Please ask for a new one.")
    if not hmac.compare_digest(row["hash"], _hash(phone, (data.otp or "").strip())):
        await db.otp_codes.update_one({"_id": phone}, {"$inc": {"tries": 1}})
        raise HTTPException(status_code=400, detail="Wrong code. Please check and try again.")

    user = await find_user_by_phone(phone)
    if not user:
        name = (data.name or "").strip()
        if not name:
            # Code is right but this is a new number: ask for a name, keep the code valid.
            return {"need_details": True}
        email = (data.email or "").strip().lower()
        if email:
            if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
                raise HTTPException(status_code=400, detail="Enter a valid email or leave it empty")
            if await db.users.find_one({"email": email}):
                raise HTTPException(status_code=400, detail="This email already has an account. Sign in with email and password, then add your mobile number in your profile.")
        else:
            email = f"m{phone}@phone.gobnb.co.in"  # placeholder: accounts are keyed by email
        role = data.role if data.role in ("guest", "host") else "guest"
        res = await db.users.insert_one({
            "email": email, "name": name, "role": role, "phone": "+" + phone, "phone_e164": phone,
            "phone_verified": True, "is_active": True, "created_at": now_utc()})
        user = await db.users.find_one({"_id": res.inserted_id})
        try:
            from mailer import welcome_email
            await welcome_email(dict(user))
        except Exception as e:
            logger.error(f"welcome email failed: {e}")
    elif not user.get("phone_verified"):
        await db.users.update_one({"_id": user["_id"]}, {"$set": {"phone_verified": True}})
    if user.get("is_active") is False:
        raise HTTPException(status_code=403, detail="Account is deactivated. Please contact support.")
    await db.otp_codes.delete_one({"_id": phone})
    user["id"] = str(user["_id"])
    token = create_access_token(data={"sub": user["email"], "role": user["role"]})
    return {"access_token": token, "token_type": "bearer", "user": User(**user)}


# ---------------------------------------------------------------- admin

class SmsSettingsIn(BaseModel):
    enabled: Optional[bool] = None
    msg91_authkey: Optional[str] = None       # empty/None = keep the saved one
    msg91_template_id: Optional[str] = None
    demo_otp: Optional[bool] = None


async def _sms_view() -> dict:
    s = await get_sms_settings()
    return {"enabled": s["enabled"], "msg91_authkey_masked": _mask(s["authkey"]),
            "msg91_template_id": s["template_id"],
            "ready": sms_ready(s), "demo_otp": bool(s["demo"]), "demo_active": demo_mode(s)}


def _need_super(u: User):
    if u.role != "super_admin":
        raise HTTPException(status_code=403, detail="Super Admin access required")


@router.get("/admin/settings/sms")
async def admin_get_sms(current_user: User = Depends(get_current_user)):
    _need_super(current_user)
    return await _sms_view()


@router.put("/admin/settings/sms")
async def admin_save_sms(data: SmsSettingsIn, current_user: User = Depends(get_current_user)):
    _need_super(current_user)
    upd: dict = {"updated_at": now_utc().isoformat()}
    if data.enabled is not None:
        upd["enabled"] = data.enabled
    if data.msg91_authkey:
        upd["msg91_authkey"] = _encrypt(data.msg91_authkey.strip())
    if data.msg91_template_id is not None:
        upd["msg91_template_id"] = data.msg91_template_id.strip()
    if data.demo_otp is not None:
        upd["demo_otp"] = data.demo_otp
    await db.settings.update_one({"_id": "sms"}, {"$set": upd}, upsert=True)
    return await _sms_view()


class SmsTestIn(BaseModel):
    phone: str


@router.post("/admin/settings/sms/test")
async def admin_test_sms(data: SmsTestIn, current_user: User = Depends(get_current_user)):
    """Sends a real OTP SMS to the given number to check the MSG91 settings."""
    _need_super(current_user)
    s = await get_sms_settings()
    if not (s["authkey"] and s["template_id"]):
        return {"ok": False, "message": "Save the MSG91 Auth Key and Template ID first"}
    phone = normalize_phone(data.phone)
    try:
        await _send_via_msg91(s, phone, f"{secrets.randbelow(1_000_000):06d}")
    except HTTPException:
        return {"ok": False, "message": "MSG91 did not accept the request. Check the Auth Key, the Template ID (DLT approved) and your MSG91 balance."}
    return {"ok": True, "message": f"Test SMS sent to +{phone}"}
