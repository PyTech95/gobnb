"""
Push notifications: every in-app notification (booking confirmed, new message,
listing approved, price drop ...) also pops up on the user's phone / computer.

Two channels:
* Web Push (website, installed PWA, Android Chrome, desktop browsers). Keys are
  generated automatically on first use, nothing to set up.
* Firebase Cloud Messaging (the Android / iOS store apps). Needs a Firebase
  service-account JSON pasted by the Super Admin in Admin > System Settings >
  Push notifications, plus google-services.json / APNs key in the app build.
  Until then the apps simply don't register.

Users choose which kinds they want (GET/PUT /api/push/prefs).
"""
import asyncio
import base64
import json
import time
import uuid
from typing import Optional

import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from server import User, db, get_current_user, logger


def now_utc():
    from datetime import datetime, timezone
    return datetime.now(timezone.utc)

router = APIRouter(prefix="/api")
SETTINGS_ID = "push"
KINDS = {  # pref key -> notification types it covers
    "bookings": {"booking_confirmed", "booking_declined", "booking_request", "booking_cancelled", "payment",
                 "date_change", "refund", "checkin_reminder", "review_reminder", "booking"},
    "messages": {"message", "support"},
    "deals": {"price_drop", "offer", "referral", "wishlist"},
    "hosting": {"listing_approved", "listing_rejected", "payout", "verification", "host"},
}


def _kind_of(type_: str) -> str:
    for k, types in KINDS.items():
        if type_ in types or any(type_.startswith(t) for t in types):
            return k
    return "bookings"


# ------------------------------------------------------------------ keys

def _b64u(b: bytes) -> str:
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode()


async def _settings() -> dict:
    row = await db.settings.find_one({"_id": SETTINGS_ID}) or {}
    if not row.get("vapid_private"):
        from cryptography.hazmat.primitives import serialization
        from cryptography.hazmat.primitives.asymmetric import ec
        from features import _encrypt
        key = ec.generate_private_key(ec.SECP256R1())
        priv_pem = key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8,
                                     serialization.NoEncryption()).decode()
        pub = key.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
        upd = {"vapid_private": _encrypt(priv_pem), "vapid_public": _b64u(pub), "created_at": now_utc().isoformat()}
        await db.settings.update_one({"_id": SETTINGS_ID}, {"$set": upd}, upsert=True)
        row = await db.settings.find_one({"_id": SETTINGS_ID}) or {}
    return row


async def _fcm_account(row: dict) -> Optional[dict]:
    if not row.get("fcm_service_account"):
        return None
    from features import _decrypt
    try:
        return json.loads(_decrypt(row["fcm_service_account"]))
    except Exception:
        return None


_FCM_TOKEN = {"token": None, "exp": 0}


def _fcm_access_token(account: dict) -> str:
    if _FCM_TOKEN["token"] and _FCM_TOKEN["exp"] > time.time() + 60:
        return _FCM_TOKEN["token"]
    from google.auth.transport.requests import Request as GRequest
    from google.oauth2 import service_account
    creds = service_account.Credentials.from_service_account_info(
        account, scopes=["https://www.googleapis.com/auth/firebase.messaging"])
    creds.refresh(GRequest())
    _FCM_TOKEN.update(token=creds.token, exp=creds.expiry.timestamp() if creds.expiry else time.time() + 3000)
    return creds.token


# ------------------------------------------------------------------ sending

def _send_web_sync(sub: dict, payload: dict, private_pem: str, contact: str) -> int:
    from py_vapid import Vapid
    from pywebpush import WebPushException, webpush
    try:
        webpush(subscription_info=sub, data=json.dumps(payload), vapid_private_key=Vapid.from_pem(private_pem.encode()),
                vapid_claims={"sub": contact}, ttl=86400, timeout=10)
        return 201
    except WebPushException as e:
        return getattr(e.response, "status_code", 0) or 0
    except Exception as e:
        logger.warning(f"web push failed: {e}")
        return 0


async def _send_fcm(account: dict, token: str, payload: dict) -> int:
    try:
        access = await asyncio.to_thread(_fcm_access_token, account)
        msg = {"message": {
            "token": token,
            "notification": {"title": payload["title"], "body": payload.get("body", "")},
            "data": {"link": payload.get("link", ""), "type": payload.get("type", "")},
            "android": {"priority": "high", "notification": {"channel_id": "gobnb_default", "color": "#E07B39"}},
            "apns": {"payload": {"aps": {"sound": "default"}}},
        }}
        async with httpx.AsyncClient(timeout=10) as c:
            r = await c.post(f"https://fcm.googleapis.com/v1/projects/{account['project_id']}/messages:send",
                             headers={"Authorization": f"Bearer {access}"}, json=msg)
        if r.status_code == 404 or (r.status_code == 400 and "registration" in r.text.lower()):
            return 410
        return r.status_code
    except Exception as e:
        logger.warning(f"FCM push failed: {e}")
        return 0


async def send_push(user_id: str, type_: str, title: str, body: str = "", link: str = "") -> int:
    """Send to all of the user's devices that want this kind. Returns how many got it."""
    if not user_id:
        return 0
    subs = await db.push_subscriptions.find({"user_id": str(user_id)}).to_list(20)
    if not subs:
        return 0
    prefs = (await db.users.find_one({"_id": _oid(user_id)}, {"push_prefs": 1}) or {}).get("push_prefs") or {}
    if prefs.get(_kind_of(type_)) is False:
        return 0
    row = await _settings()
    if row.get("enabled") is False:
        return 0
    from features import PUBLIC_WEB_URL, _decrypt
    payload = {"title": title[:120], "body": (body or "")[:240], "link": link or "/", "type": type_,
               "icon": "/icons/icon-192.png", "tag": f"{type_}:{link}"}
    pem = _decrypt(row["vapid_private"])
    contact = row.get("contact") or f"mailto:support@{PUBLIC_WEB_URL.split('//')[-1].split('/')[0] or 'gobnb.co.in'}"
    account = await _fcm_account(row)
    sent = 0
    for s in subs:
        if s.get("kind") == "web":
            code = await asyncio.to_thread(_send_web_sync, s["subscription"], payload, pem, contact)
        elif s.get("kind") == "fcm" and account:
            code = await _send_fcm(account, s["token"], payload)
        else:
            continue
        if code in (404, 410):
            await db.push_subscriptions.delete_one({"_id": s["_id"]})
        elif 200 <= code < 300:
            sent += 1
            await db.push_subscriptions.update_one({"_id": s["_id"]}, {"$set": {"last_ok_at": now_utc().isoformat()}})
    return sent


def push_in_background(user_id: str, type_: str, title: str, body: str = "", link: str = ""):
    async def run():
        try:
            await send_push(user_id, type_, title, body, link)
        except Exception as e:
            logger.warning(f"push failed: {e}")
    try:
        asyncio.get_running_loop().create_task(run())
    except RuntimeError:
        pass


def _oid(x):
    from server import oid
    try:
        return oid(x)
    except Exception:
        return x


# ------------------------------------------------------------------ API

class SubscribeIn(BaseModel):
    kind: str                       # web | fcm
    subscription: Optional[dict] = None   # web: PushSubscription.toJSON()
    token: Optional[str] = None           # fcm device token
    platform: Optional[str] = None        # android | ios | web
    device: Optional[str] = None


@router.get("/push/config")
async def push_config():
    row = await _settings()
    return {"web_public_key": row["vapid_public"], "enabled": row.get("enabled", True),
            "native_enabled": bool(row.get("fcm_service_account")) and row.get("enabled", True)}


@router.post("/push/subscribe")
async def subscribe(data: SubscribeIn, current_user: User = Depends(get_current_user)):
    uid = str(current_user.id)
    if data.kind == "web":
        sub = data.subscription or {}
        ep = str(sub.get("endpoint") or "")
        keys = sub.get("keys") or {}
        if not ep.startswith("https://") or not keys.get("p256dh") or not keys.get("auth") or len(ep) > 1000:
            raise HTTPException(status_code=400, detail="Invalid push subscription")
        key = {"kind": "web", "endpoint": ep}
        doc = {"subscription": {"endpoint": ep, "keys": {"p256dh": keys["p256dh"], "auth": keys["auth"]}}}
    elif data.kind == "fcm":
        tok = (data.token or "").strip()
        if not (20 <= len(tok) <= 4096):
            raise HTTPException(status_code=400, detail="Invalid device token")
        key = {"kind": "fcm", "token": tok}
        doc = {}
    else:
        raise HTTPException(status_code=400, detail="kind must be web or fcm")
    await db.push_subscriptions.update_one(key, {"$set": {**key, **doc, "user_id": uid, "platform": data.platform or data.kind,
                                                          "device": (data.device or "")[:120], "updated_at": now_utc().isoformat()},
                                                 "$setOnInsert": {"id": str(uuid.uuid4()), "created_at": now_utc().isoformat()}},
                                           upsert=True)
    # keep at most 10 devices per user
    rows = await db.push_subscriptions.find({"user_id": uid}).sort("updated_at", -1).to_list(50)
    for r in rows[10:]:
        await db.push_subscriptions.delete_one({"_id": r["_id"]})
    return {"ok": True, "devices": min(len(rows), 10)}


class UnsubscribeIn(BaseModel):
    endpoint: Optional[str] = None
    token: Optional[str] = None


@router.post("/push/unsubscribe")
async def unsubscribe(data: UnsubscribeIn, current_user: User = Depends(get_current_user)):
    q: dict = {"user_id": str(current_user.id)}
    if data.endpoint:
        q["endpoint"] = data.endpoint
    elif data.token:
        q["token"] = data.token
    res = await db.push_subscriptions.delete_many(q)
    return {"ok": True, "removed": res.deleted_count}


@router.get("/push/prefs")
async def get_prefs(current_user: User = Depends(get_current_user)):
    u = await db.users.find_one({"_id": _oid(current_user.id)}, {"push_prefs": 1}) or {}
    p = u.get("push_prefs") or {}
    devices = await db.push_subscriptions.count_documents({"user_id": str(current_user.id)})
    return {"prefs": {k: p.get(k, True) for k in KINDS}, "devices": devices}


@router.put("/push/prefs")
async def set_prefs(data: dict, current_user: User = Depends(get_current_user)):
    clean = {k: bool(v) for k, v in (data or {}).items() if k in KINDS}
    await db.users.update_one({"_id": _oid(current_user.id)}, {"$set": {f"push_prefs.{k}": v for k, v in clean.items()}})
    return await get_prefs(current_user)


@router.post("/push/test")
async def test_push(current_user: User = Depends(get_current_user)):
    n = await send_push(str(current_user.id), "test", "GoBnB notifications are on 🎉",
                        "You'll get booking updates and host messages here.", "/dashboard")
    return {"ok": n > 0, "sent": n}


# ------------------------------------------------------------------ admin

def _require_super(user: User):
    if user.role != "super_admin":
        raise HTTPException(status_code=403, detail="Super Admin access required")


async def _admin_view(row: dict) -> dict:
    acc = await _fcm_account(row)
    by = {}
    async for s in db.push_subscriptions.find({}, {"platform": 1}):
        by[s.get("platform") or "web"] = by.get(s.get("platform") or "web", 0) + 1
    return {"enabled": row.get("enabled", True), "web_ready": bool(row.get("vapid_public")),
            "fcm_project": acc.get("project_id") if acc else None, "fcm_email": acc.get("client_email") if acc else None,
            "devices": by}


@router.get("/admin/settings/push")
async def admin_get(current_user: User = Depends(get_current_user)):
    _require_super(current_user)
    return await _admin_view(await _settings())


class PushSettingsIn(BaseModel):
    enabled: Optional[bool] = None
    fcm_service_account: Optional[str] = None
    clear_fcm: Optional[bool] = None


@router.put("/admin/settings/push")
async def admin_save(data: PushSettingsIn, current_user: User = Depends(get_current_user)):
    _require_super(current_user)
    from features import _encrypt
    await _settings()
    upd: dict = {"updated_at": now_utc().isoformat()}
    if data.enabled is not None:
        upd["enabled"] = data.enabled
    if data.clear_fcm:
        upd["fcm_service_account"] = ""
    elif data.fcm_service_account and data.fcm_service_account.strip():
        try:
            acc = json.loads(data.fcm_service_account)
            assert acc.get("type") == "service_account" and acc.get("project_id") and acc.get("private_key")
        except Exception:
            raise HTTPException(status_code=400, detail="Paste the whole Firebase service account JSON file (Project settings > Service accounts > Generate new private key)")
        upd["fcm_service_account"] = _encrypt(json.dumps(acc))
        _FCM_TOKEN.update(token=None, exp=0)
    await db.settings.update_one({"_id": SETTINGS_ID}, {"$set": upd}, upsert=True)
    return await _admin_view(await _settings())
