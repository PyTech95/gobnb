"""
Engagement features:
- Support chat (guests, hosts <-> GoBnB team), with an optional AI first-reply assistant
  and booking context. Admins answer from Admin > Support inbox.
- Review prompts: email + in-app reminder after check-out, and a pending-review check
  before the next booking.
- Visitor analytics with cookie consent (DPDP-friendly): events are stored per visitor only
  when the visitor accepted analytics cookies; otherwise only anonymous daily counts.
- User journey: one timeline per visitor / user (pages, searches, listings viewed, bookings, stays).
"""
import asyncio
import hashlib
import re
import uuid
from datetime import datetime, timedelta, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field

from server import User, _to_utc, db, get_current_user, logger, oid, optional_user, prop_query, ws_manager
from features import PUBLIC_WEB_URL, clean, notify, now_utc
import ai_helper

router = APIRouter(prefix="/api")


def _iso(d: datetime) -> str:
    return d.astimezone(timezone.utc).isoformat()


def _is_admin(u: User) -> bool:
    return u.role in ("super_admin", "admin")


async def _admin_ids() -> List[str]:
    return [str(a["_id"]) async for a in db.users.find({"role": {"$in": ["super_admin", "admin"]}, "is_active": {"$ne": False}}, {"_id": 1})]


# ================================================================ SUPPORT CHAT

FAQ = """GoBnB facts (use these, do not invent others):
- GoBnB is an Indian marketplace for homestays, villas, resorts and hotels. Website gobnb.co.in, Android/iOS app.
- Guests pay online by UPI, cards or netbanking (Razorpay). A guest service fee is shown before payment.
- Hosts list for FREE with 0% commission. Listings are checked by the GoBnB team before going live (usually within 24 hours).
- Host payouts go to the bank account/UPI saved in Host > Settings > Payouts, after the guest checks in.
- Cancellation policies: Flexible = full refund up to 24h before check-in. Moderate = full refund up to 5 days before, 50% up to 24h before.
  Strict = full refund up to 14 days before, 50% up to 7 days before. Refunds reach the original payment method in 5-7 working days.
- Guests can message their host from Trips > the booking > Message host. The host's address, Wi-Fi and arrival guide show after confirmation.
- Instant Book listings are confirmed as soon as payment succeeds; other requests wait for the host (up to 24 hours), and are fully refunded if declined.
- To list a property: Become a host > List your property. You can import your existing Airbnb/MakeMyTrip/Booking.com listing by pasting its link,
  and sync calendars with iCal so you never get double bookings.
- Hosts upload ID proof, address proof and ownership proof in Host > Verification; documents are checked automatically and by the team.
- Reviews: guests can review a stay after check-out from Trips."""

SUPPORT_SYSTEM = (
    "You are Gia, the friendly GoBnB support assistant. Reply in the user's language (English, Hindi or Hinglish), "
    "in 1-4 short sentences. Use only the facts below and the booking details given. Never promise refunds, "
    "exceptions or money; never ask for card numbers, OTPs or passwords. If the user asks for a person, is upset, "
    "reports a safety issue, a payment problem, a dispute, or anything you cannot solve from the facts, say a GoBnB "
    "team member will join this chat shortly and end your reply with the exact token [HANDOFF].\n\n" + FAQ
)


class SupportStartIn(BaseModel):
    message: str = Field(min_length=1, max_length=3000)
    subject: Optional[str] = Field(default=None, max_length=120)
    booking_id: Optional[str] = None
    category: Optional[str] = Field(default=None, max_length=40)


class SupportMsgIn(BaseModel):
    content: str = Field(min_length=1, max_length=3000)


async def _booking_context(booking_id: Optional[str], user: User) -> Optional[dict]:
    if not booking_id:
        return None
    b = await db.bookings.find_one({"$or": [{"_id": oid(booking_id)}, {"id": booking_id}]})
    if not b or (str(user.id) not in (b.get("guest_id"), b.get("host_id")) and not _is_admin(user)):
        return None
    p = await db.properties.find_one(prop_query(str(b.get("property_id")))) or {}
    return {"booking_id": str(b["_id"]), "property": p.get("title"), "check_in": str(b.get("check_in", ""))[:10],
            "check_out": str(b.get("check_out", ""))[:10], "status": b.get("status"),
            "payment_status": b.get("payment_status"), "total": b.get("total_price")}


async def _push(thread: dict, message: dict):
    payload = {"type": "support_message", "thread_id": thread["id"], "message": message}
    targets = set(await _admin_ids()) | {thread["user_id"]}
    for uid in targets:
        try:
            await ws_manager.send_personal_message(payload, uid)
        except Exception:
            pass


async def _add_message(thread: dict, sender: str, name: str, content: str, sender_id: Optional[str] = None) -> dict:
    msg = {"id": str(uuid.uuid4()), "thread_id": thread["id"], "sender": sender, "sender_id": sender_id,
           "sender_name": name, "content": content, "created_at": now_utc().isoformat()}
    await db.support_messages.insert_one(dict(msg))
    upd = {"last_message": content[:140], "last_at": msg["created_at"]}
    inc = {}
    if sender == "user":
        inc["unread_admin"] = 1
    else:
        inc["unread_user"] = 1
    await db.support_threads.update_one({"id": thread["id"]}, {"$set": upd, "$inc": inc})
    await _push(thread, msg)
    return msg


async def _bot_reply(thread: dict):
    """AI first reply; hands the chat to a person when needed."""
    if thread.get("status") == "with_agent":
        return
    row = await db.settings.find_one({"_id": "ai"}) or {}
    history = await db.support_messages.find({"thread_id": thread["id"]}).sort("created_at", 1).to_list(40)
    answer = None
    if row.get("support_bot", True) and await ai_helper.ai_enabled():
        ctx = thread.get("booking") or {}
        msgs = []
        for m in history:
            role = "user" if m["sender"] == "user" else "assistant"
            text = m["content"]
            if msgs and msgs[-1]["role"] == role:
                msgs[-1]["content"] += "\n" + text
            else:
                msgs.append({"role": role, "content": text})
        if msgs and msgs[0]["role"] == "assistant":
            msgs.insert(0, {"role": "user", "content": "(chat started)"})
        system = SUPPORT_SYSTEM + f"\n\nUser: {thread.get('user_name')} ({thread.get('user_role')})."
        if ctx:
            system += f"\nBooking in question: {ctx}"
        answer = await ai_helper.ask_text(system, msgs, max_tokens=800)
    handoff = False
    if answer is None:
        if len(history) <= 1:
            answer = ("Thanks for reaching out! A GoBnB team member will reply here shortly "
                      "(usually within 15 minutes, 8 AM - 11 PM). You'll also get a notification.")
        handoff = True
    elif "[HANDOFF]" in answer:
        answer = answer.replace("[HANDOFF]", "").strip()
        handoff = True
    if answer and not (handoff and len(history) > 1 and thread.get("status") == "waiting_agent"):
        await _add_message(thread, "bot", "Gia (GoBnB assistant)", answer)
    if handoff and thread.get("status") != "waiting_agent":
        await db.support_threads.update_one({"id": thread["id"]}, {"$set": {"status": "waiting_agent"}})
        for aid in await _admin_ids():
            await notify(aid, "support", f"Support chat: {thread.get('user_name')}", thread.get("last_message") or "",
                         "/super-admin?tab=support", email=False)


@router.post("/support/threads")
async def support_start(data: SupportStartIn, current_user: User = Depends(get_current_user)):
    ctx = await _booking_context(data.booking_id, current_user)
    thread = {"id": str(uuid.uuid4()), "user_id": str(current_user.id), "user_name": current_user.name,
              "user_email": current_user.email, "user_role": current_user.role,
              "subject": (data.subject or (f"Booking: {ctx['property']}" if ctx else data.message[:60])).strip(),
              "category": data.category or ("booking" if ctx else "general"), "booking": ctx,
              "status": "open", "unread_user": 0, "unread_admin": 0, "created_at": now_utc().isoformat(),
              "last_at": now_utc().isoformat(), "last_message": ""}
    await db.support_threads.insert_one(dict(thread))
    await _add_message(thread, "user", current_user.name, data.message.strip(), str(current_user.id))
    thread = await db.support_threads.find_one({"id": thread["id"]}, {"_id": 0})
    asyncio.create_task(_bot_reply(thread))
    return thread


@router.get("/support/threads")
async def support_my_threads(current_user: User = Depends(get_current_user)):
    rows = await db.support_threads.find({"user_id": str(current_user.id)}, {"_id": 0}).sort("last_at", -1).to_list(50)
    return rows


async def _thread_for(thread_id: str, user: User) -> dict:
    t = await db.support_threads.find_one({"id": thread_id}, {"_id": 0})
    if not t or (t["user_id"] != str(user.id) and not _is_admin(user)):
        raise HTTPException(status_code=404, detail="Chat not found")
    return t


@router.get("/support/threads/{thread_id}")
async def support_thread(thread_id: str, current_user: User = Depends(get_current_user)):
    t = await _thread_for(thread_id, current_user)
    msgs = await db.support_messages.find({"thread_id": thread_id}, {"_id": 0}).sort("created_at", 1).to_list(500)
    field = "unread_admin" if _is_admin(current_user) and t["user_id"] != str(current_user.id) else "unread_user"
    await db.support_threads.update_one({"id": thread_id}, {"$set": {field: 0}})
    return {"thread": t, "messages": msgs}


@router.post("/support/threads/{thread_id}/messages")
async def support_send(thread_id: str, data: SupportMsgIn, current_user: User = Depends(get_current_user)):
    t = await _thread_for(thread_id, current_user)
    if _is_admin(current_user) and t["user_id"] != str(current_user.id):
        msg = await _add_message(t, "agent", f"{current_user.name.split(' ')[0]} (GoBnB team)", data.content.strip(), str(current_user.id))
        await db.support_threads.update_one({"id": thread_id}, {"$set": {"status": "with_agent", "agent": current_user.name}})
        await notify(t["user_id"], "support", "GoBnB support replied", data.content[:140], "/?support=" + thread_id, email=True)
        return msg
    if t["status"] == "resolved":
        await db.support_threads.update_one({"id": thread_id}, {"$set": {"status": "open"}})
        t["status"] = "open"
    msg = await _add_message(t, "user", current_user.name, data.content.strip(), str(current_user.id))
    if t["status"] in ("open",):
        asyncio.create_task(_bot_reply(await db.support_threads.find_one({"id": thread_id}, {"_id": 0})))
    elif t["status"] == "with_agent":
        for aid in await _admin_ids():
            await notify(aid, "support", f"New message from {current_user.name}", data.content[:140], "/super-admin?tab=support", email=False)
    return msg


@router.post("/support/threads/{thread_id}/agent")
async def support_request_agent(thread_id: str, current_user: User = Depends(get_current_user)):
    t = await _thread_for(thread_id, current_user)
    if t["status"] not in ("waiting_agent", "with_agent"):
        await db.support_threads.update_one({"id": thread_id}, {"$set": {"status": "waiting_agent"}})
        await _add_message(t, "bot", "Gia (GoBnB assistant)", "Connecting you to a GoBnB team member. They will reply here shortly.")
        for aid in await _admin_ids():
            await notify(aid, "support", f"{current_user.name} wants to talk to support", t.get("subject", ""), "/super-admin?tab=support", email=False)
    return {"ok": True}


class StatusIn(BaseModel):
    status: str = Field(pattern="^(open|waiting_agent|with_agent|resolved)$")


@router.post("/support/threads/{thread_id}/status")
async def support_status(thread_id: str, data: StatusIn, current_user: User = Depends(get_current_user)):
    t = await _thread_for(thread_id, current_user)
    if not _is_admin(current_user) and data.status != "resolved":
        raise HTTPException(status_code=403, detail="Not allowed")
    await db.support_threads.update_one({"id": thread_id}, {"$set": {"status": data.status}})
    if data.status == "resolved":
        await _add_message(t, "bot", "GoBnB", "This chat was marked as resolved. Write again any time if you need more help.")
    return {"ok": True}


@router.get("/admin/support/threads")
async def admin_support_threads(status: str = "active", current_user: User = Depends(get_current_user)):
    if not _is_admin(current_user):
        raise HTTPException(status_code=403, detail="Admin access required")
    q: dict = {}
    if status == "active":
        q["status"] = {"$ne": "resolved"}
    elif status != "all":
        q["status"] = status
    rows = await db.support_threads.find(q, {"_id": 0}).sort("last_at", -1).to_list(300)
    counts = {}
    async for r in db.support_threads.find({}, {"status": 1}):
        counts[r["status"]] = counts.get(r["status"], 0) + 1
    unread = sum(r.get("unread_admin", 0) for r in rows)
    return {"items": rows, "counts": counts, "unread": unread}


@router.get("/support/unread")
async def support_unread(current_user: User = Depends(get_current_user)):
    if _is_admin(current_user):
        n = 0
        async for r in db.support_threads.find({"status": {"$ne": "resolved"}}, {"unread_admin": 1}):
            n += r.get("unread_admin", 0)
        return {"unread": n}
    n = 0
    async for r in db.support_threads.find({"user_id": str(current_user.id)}, {"unread_user": 1}):
        n += r.get("unread_user", 0)
    return {"unread": n}


# ================================================================ REVIEW PROMPTS

def _stay_over(b: dict) -> bool:
    co = _to_utc(b.get("check_out"))
    return b.get("status") == "completed" or (b.get("status") == "confirmed" and co is not None and co <= now_utc())


@router.get("/reviews/pending")
async def pending_reviews(include_snoozed: bool = False, current_user: User = Depends(get_current_user)):
    """Past stays of this guest that have no review yet (newest first)."""
    out = []
    async for b in db.bookings.find({"guest_id": str(current_user.id), "status": {"$in": ["completed", "confirmed"]}}).sort("check_out", -1).limit(30):
        if not _stay_over(b):
            continue
        if await db.reviews.find_one({"booking_id": str(b["_id"])}):
            continue
        snooze = _to_utc(b.get("review_snoozed_until"))
        if snooze and snooze > now_utc() and not include_snoozed:
            continue
        p = await db.properties.find_one(prop_query(str(b.get("property_id")))) or {}
        out.append({"booking_id": str(b["_id"]), "property_id": str(b.get("property_id")), "property_title": p.get("title", "Your stay"),
                    "property_image": (p.get("images") or [None])[0], "location": p.get("location"),
                    "check_in": str(b.get("check_in", ""))[:10], "check_out": str(b.get("check_out", ""))[:10]})
    return {"items": out}


@router.post("/reviews/pending/{booking_id}/later")
async def snooze_review(booking_id: str, current_user: User = Depends(get_current_user)):
    await db.bookings.update_one({"_id": oid(booking_id), "guest_id": str(current_user.id)},
                                 {"$set": {"review_snoozed_until": _iso(now_utc() + timedelta(days=2))}})
    return {"ok": True}


async def _review_request_loop():
    """After check-out: email + in-app 'How was your stay?'; one reminder 3 days later."""
    await asyncio.sleep(90)
    while True:
        try:
            now = now_utc()
            async for b in db.bookings.find({"status": {"$in": ["confirmed", "completed"]},
                                             "$or": [{"review_requested_at": None}, {"review_reminded_at": None}]}):
                if not _stay_over(b) or await db.reviews.find_one({"booking_id": str(b["_id"])}):
                    continue
                p = await db.properties.find_one(prop_query(str(b.get("property_id")))) or {}
                title = p.get("title", "your stay")
                link = f"/dashboard?review={b['_id']}"
                if not b.get("review_requested_at"):
                    await notify(b.get("guest_id"), "review_request", f"How was your stay at {title}?",
                                 f"Thanks for staying with GoBnB! Rate {title} in 30 seconds. Your review helps other travellers and the host.",
                                 link, email=True)
                    await db.bookings.update_one({"_id": b["_id"]}, {"$set": {"review_requested_at": _iso(now)}})
                elif not b.get("review_reminded_at"):
                    asked = _to_utc(b.get("review_requested_at"))
                    if asked and asked < now - timedelta(days=3):
                        await notify(b.get("guest_id"), "review_request", f"Reminder: review {title}",
                                     "Your feedback takes 30 seconds and really helps. Thank you!", link, email=True)
                        await db.bookings.update_one({"_id": b["_id"]}, {"$set": {"review_reminded_at": _iso(now)}})
        except Exception as e:
            logger.warning(f"review-request job failed: {e}")
        await asyncio.sleep(1800)


# ================================================================ ANALYTICS

class TrackEvent(BaseModel):
    type: str = Field(max_length=40)
    path: Optional[str] = Field(default=None, max_length=300)
    title: Optional[str] = Field(default=None, max_length=200)
    props: Optional[dict] = None
    ts: Optional[str] = None


class TrackIn(BaseModel):
    vid: str = Field(min_length=8, max_length=64)
    sid: Optional[str] = Field(default=None, max_length=64)
    consent: Optional[dict] = None
    referrer: Optional[str] = Field(default=None, max_length=500)
    utm: Optional[dict] = None
    screen: Optional[str] = Field(default=None, max_length=20)
    lang: Optional[str] = Field(default=None, max_length=20)
    tz: Optional[str] = Field(default=None, max_length=60)
    app: Optional[str] = Field(default=None, max_length=20)
    events: List[TrackEvent] = Field(default_factory=list, max_length=50)


def _ua_info(ua: str) -> dict:
    u = ua or ""
    device = "Tablet" if re.search(r"iPad|Tablet", u) else "Mobile" if re.search(r"Mobi|Android|iPhone", u) else "Desktop"
    os_ = ("Android" if "Android" in u else "iOS" if re.search(r"iPhone|iPad|iOS", u) else "Windows" if "Windows" in u
           else "macOS" if "Mac OS" in u else "Linux" if "Linux" in u else "Other")
    browser = ("Edge" if "Edg/" in u else "Samsung" if "SamsungBrowser" in u else "Opera" if "OPR/" in u
               else "Chrome" if "Chrome/" in u else "Firefox" if "Firefox/" in u else "Safari" if "Safari/" in u else "Other")
    bot = bool(re.search(r"bot|crawl|spider|slurp|preview|headless|lighthouse", u, re.I))
    return {"device": device, "os": os_, "browser": browser, "bot": bot}


def _client_ip(request: Request) -> str:
    fwd = request.headers.get("x-forwarded-for", "")
    return (fwd.split(",")[0].strip() if fwd else (request.client.host if request.client else "")) or ""


def _ref_host(ref: Optional[str]) -> str:
    if not ref:
        return "Direct"
    m = re.match(r"^https?://([^/]+)", ref)
    host = (m.group(1) if m else ref).lower().replace("www.", "")
    return host or "Direct"


@router.post("/track")
async def track(data: TrackIn, request: Request):
    user = await optional_user(request)
    ua = request.headers.get("user-agent", "")
    info = _ua_info(ua)
    if info["bot"]:
        return {"ok": True}
    day = now_utc().strftime("%Y-%m-%d")
    pageviews = sum(1 for e in data.events if e.type == "page_view")
    analytics_ok = bool((data.consent or {}).get("analytics"))
    # Anonymous daily totals are always kept (no personal data): lets the admin see total traffic.
    if pageviews:
        await db.analytics_daily.update_one({"_id": day}, {"$inc": {"pageviews": pageviews,
                                            "consented_pageviews": pageviews if analytics_ok else 0}}, upsert=True)
    if not analytics_ok:
        if any(e.type == "consent" for e in data.events):
            await db.analytics_daily.update_one({"_id": day}, {"$inc": {"consent_declined": 1}}, upsert=True)
        return {"ok": True, "stored": False}

    now = now_utc().isoformat()
    ip = _client_ip(request)
    uid = str(user.id) if user else None
    visitor_upd = {"last_seen": now, "device": info["device"], "os": info["os"], "browser": info["browser"],
                   "ip": ip, "lang": data.lang, "tz": data.tz, "screen": data.screen, "app": data.app or "web",
                   "consent": data.consent}
    if uid:
        visitor_upd.update(user_id=uid, user_name=user.name, user_email=user.email, user_role=user.role)
    new_session = False
    if data.sid:
        r = await db.analytics_sessions.update_one({"_id": data.sid}, {"$set": {"last_at": now, "vid": data.vid, "user_id": uid},
                                                   "$inc": {"pageviews": pageviews, "events": len(data.events)}}, upsert=False)
        if r.matched_count == 0:
            new_session = True
            first_path = next((e.path for e in data.events if e.path), None)
            await db.analytics_sessions.insert_one({"_id": data.sid, "vid": data.vid, "user_id": uid, "started_at": now, "last_at": now,
                                                    "pageviews": pageviews, "events": len(data.events), "landing": first_path,
                                                    "referrer": _ref_host(data.referrer), "utm": data.utm or None,
                                                    "device": info["device"], "day": day})
    set_on_insert = {"first_seen": now, "first_referrer": _ref_host(data.referrer), "first_utm": data.utm or None,
                     "landing": next((e.path for e in data.events if e.path), None)}
    await db.visitors.update_one({"_id": data.vid}, {"$set": visitor_upd, "$setOnInsert": set_on_insert,
                                                     "$inc": {"pageviews": pageviews, "sessions": 1 if new_session else 0}}, upsert=True)
    docs = []
    for e in data.events[:50]:
        docs.append({"vid": data.vid, "sid": data.sid, "user_id": uid, "type": e.type, "path": e.path, "title": e.title,
                     "props": e.props or None, "ts": now, "client_ts": e.ts, "day": day, "device": info["device"],
                     "referrer": _ref_host(data.referrer) if e.type == "page_view" else None,
                     "expire_at": now_utc() + timedelta(days=400)})
    if docs:
        await db.analytics_events.insert_many(docs)
    if uid:
        # Link earlier anonymous events of this browser to the signed-in user
        await db.analytics_events.update_many({"vid": data.vid, "user_id": None}, {"$set": {"user_id": uid}})
    return {"ok": True, "stored": True}


def _since(days: int) -> str:
    return _iso(now_utc() - timedelta(days=days))


async def _top(coll, match: dict, field: str, n: int = 8) -> list:
    rows = await coll.aggregate([{"$match": match}, {"$group": {"_id": f"${field}", "count": {"$sum": 1}}},
                                 {"$sort": {"count": -1}}, {"$limit": n}]).to_list(n)
    return [{"name": r["_id"] or "Unknown", "count": r["count"]} for r in rows]


@router.get("/admin/analytics/overview")
async def analytics_overview(days: int = 7, current_user: User = Depends(get_current_user)):
    if not _is_admin(current_user):
        raise HTTPException(status_code=403, detail="Admin access required")
    days = max(1, min(days, 365))
    since = _since(days)
    ev = {"ts": {"$gte": since}}
    visitors = len(await db.analytics_events.distinct("vid", ev))
    new_visitors = await db.visitors.count_documents({"first_seen": {"$gte": since}})
    sessions = await db.analytics_sessions.count_documents({"started_at": {"$gte": since}})
    pv_consented = await db.analytics_events.count_documents({**ev, "type": "page_view"})
    start_day = (now_utc() - timedelta(days=days - 1)).strftime("%Y-%m-%d")
    daily_rows = {r["_id"]: r async for r in db.analytics_daily.find({"_id": {"$gte": start_day}})}
    total_pv = sum(r.get("pageviews", 0) for r in daily_rows.values())
    declined = sum(r.get("consent_declined", 0) for r in daily_rows.values())
    vis_by_day = {r["_id"]: r["n"] for r in await db.analytics_events.aggregate([
        {"$match": ev}, {"$group": {"_id": {"d": "$day", "v": "$vid"}}}, {"$group": {"_id": "$_id.d", "n": {"$sum": 1}}}]).to_list(400)}
    series = []
    for i in range(days):
        d = (now_utc() - timedelta(days=days - 1 - i)).strftime("%Y-%m-%d")
        series.append({"day": d, "pageviews": daily_rows.get(d, {}).get("pageviews", 0), "visitors": vis_by_day.get(d, 0)})
    live = len(await db.analytics_events.distinct("vid", {"ts": {"$gte": _iso(now_utc() - timedelta(minutes=5))}}))
    funnel_types = [("Visited", None), ("Searched", "search"), ("Viewed a stay", "property_view"),
                    ("Started booking", "booking_start"), ("Paid", "booking_paid")]
    funnel = []
    for label, t in funnel_types:
        q = dict(ev) if t is None else {**ev, "type": t}
        funnel.append({"step": label, "visitors": len(await db.analytics_events.distinct("vid", q))})
    signups = await db.users.count_documents({"created_at": {"$gte": now_utc() - timedelta(days=days)}})
    bookings = await db.bookings.count_documents({"created_at": {"$gte": now_utc() - timedelta(days=days)}})
    searches = await db.analytics_events.find({**ev, "type": "search"}, {"props": 1}).to_list(2000)
    places = {}
    for s in searches:
        loc = ((s.get("props") or {}).get("location") or "").strip().title()
        if loc:
            places[loc] = places.get(loc, 0) + 1
    return {
        "days": days, "visitors": visitors, "new_visitors": new_visitors, "sessions": sessions,
        "pageviews_total": total_pv, "pageviews_tracked": pv_consented, "consent_declined": declined,
        "live_now": live, "signups": signups, "bookings": bookings, "series": series, "funnel": funnel,
        "top_pages": await _top(db.analytics_events, {**ev, "type": "page_view"}, "path"),
        "referrers": await _top(db.analytics_sessions, {"started_at": {"$gte": since}}, "referrer"),
        "utm_sources": await _top(db.analytics_sessions, {"started_at": {"$gte": since}, "utm.utm_source": {"$exists": True}}, "utm.utm_source"),
        "devices": await _top(db.analytics_sessions, {"started_at": {"$gte": since}}, "device"),
        "browsers": await _top(db.visitors, {"last_seen": {"$gte": since}}, "browser"),
        "top_searches": sorted([{"name": k, "count": v} for k, v in places.items()], key=lambda x: -x["count"])[:8],
        "top_properties": await _top_properties(ev),
    }


async def _top_properties(ev: dict) -> list:
    rows = await db.analytics_events.aggregate([{"$match": {**ev, "type": "property_view"}},
                                                {"$group": {"_id": "$props.property_id", "count": {"$sum": 1}}},
                                                {"$sort": {"count": -1}}, {"$limit": 8}]).to_list(8)
    out = []
    for r in rows:
        if not r["_id"]:
            continue
        p = await db.properties.find_one(prop_query(str(r["_id"]))) or {}
        out.append({"name": p.get("title", "Deleted listing"), "count": r["count"], "id": str(r["_id"])})
    return out


@router.get("/admin/analytics/visitors")
async def analytics_visitors(limit: int = 100, signed_in: bool = False, q: str = "", current_user: User = Depends(get_current_user)):
    if not _is_admin(current_user):
        raise HTTPException(status_code=403, detail="Admin access required")
    query: dict = {}
    if signed_in:
        query["user_id"] = {"$ne": None}
    if q:
        rx = {"$regex": re.escape(q), "$options": "i"}
        query["$or"] = [{"user_name": rx}, {"user_email": rx}, {"ip": rx}, {"_id": rx}]
    rows = await db.visitors.find(query).sort("last_seen", -1).limit(min(limit, 500)).to_list(500)
    for r in rows:
        r["vid"] = r.pop("_id")
    return {"items": rows}


@router.get("/admin/analytics/journey")
async def analytics_journey(vid: Optional[str] = None, user_id: Optional[str] = None, current_user: User = Depends(get_current_user)):
    """Timeline for one visitor or user: pages, searches, listings viewed, bookings, stays, reviews, support chats."""
    if not _is_admin(current_user):
        raise HTTPException(status_code=403, detail="Admin access required")
    if not vid and not user_id:
        raise HTTPException(status_code=400, detail="vid or user_id required")
    visitor = None
    if vid:
        visitor = await db.visitors.find_one({"_id": vid})
        user_id = user_id or (visitor or {}).get("user_id")
    q = {"$or": [{"vid": vid}] + ([{"user_id": user_id}] if user_id else [])} if vid else {"user_id": user_id}
    events = await db.analytics_events.find(q, {"_id": 0}).sort("ts", -1).limit(500).to_list(500)
    user, stays, reviews, chats, visitors = None, [], [], [], []
    if user_id:
        u = await db.users.find_one({"_id": oid(user_id)})
        if u:
            user = {"id": str(u["_id"]), "name": u.get("name"), "email": u.get("email"), "phone": u.get("phone"),
                    "role": u.get("role"), "created_at": str(u.get("created_at", ""))}
        async for b in db.bookings.find({"guest_id": user_id}).sort("check_in", -1).limit(100):
            p = await db.properties.find_one(prop_query(str(b.get("property_id")))) or {}
            stays.append({"booking_id": str(b["_id"]), "property": p.get("title"), "location": p.get("location"),
                          "check_in": str(b.get("check_in", ""))[:10], "check_out": str(b.get("check_out", ""))[:10],
                          "status": b.get("status"), "payment_status": b.get("payment_status"), "total": b.get("total_price"),
                          "created_at": str(b.get("created_at", ""))})
        reviews = await db.reviews.find({"guest_id": user_id}, {"_id": 0, "rating": 1, "comment": 1, "property_id": 1, "created_at": 1}).to_list(100)
        chats = await db.support_threads.find({"user_id": user_id}, {"_id": 0, "id": 1, "subject": 1, "status": 1, "last_at": 1}).to_list(50)
        visitors = [v["_id"] async for v in db.visitors.find({"user_id": user_id}, {"_id": 1})]
    places = sorted({(e.get("props") or {}).get("location", "").title() for e in events if e["type"] == "search" and (e.get("props") or {}).get("location")})
    return {"visitor": visitor, "user": user, "devices": visitors, "events": events, "stays": stays, "reviews": reviews,
            "support": chats, "searched_places": places,
            "summary": {"events": len(events), "stays": len([s for s in stays if s["status"] in ("confirmed", "completed")])}}


async def start_engagement_jobs():
    asyncio.create_task(_review_request_loop())
    try:
        await db.support_threads.create_index([("user_id", 1), ("last_at", -1)])
        await db.support_messages.create_index([("thread_id", 1), ("created_at", 1)])
        await db.analytics_events.create_index([("ts", -1)])
        await db.analytics_events.create_index([("vid", 1), ("ts", -1)])
        await db.analytics_events.create_index([("user_id", 1), ("ts", -1)])
        await db.analytics_events.create_index([("type", 1), ("ts", -1)])
        await db.visitors.create_index([("last_seen", -1)])
        await db.analytics_sessions.create_index([("started_at", -1)])
        # Keep detailed events for 13 months (DPDP: don't keep personal data longer than needed)
        await db.analytics_events.create_index("expire_at", expireAfterSeconds=0)
    except Exception as e:
        logger.warning(f"engagement indexes: {e}")
