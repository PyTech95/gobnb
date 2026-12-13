"""
Guest <-> host messaging extras (WhatsApp / Airbnb style chat).

Builds on the existing db.conversations + db.messages (see server.py /conversations and /messages):
- /api/chat/inbox                enriched conversation list (other person, listing photo, trip dates, unread, online)
- /api/chat/unread               total unread messages (nav badge)
- /api/chat/{cid}/context        header + listing/trip card + host reply stats + call/WhatsApp once a booking is confirmed
- /api/chat/{cid}/poll?after=    new messages since a time, "seen" receipts, typing and online status (polled every few s)
- /api/chat/{cid}/typing         "typing..." ping
- /api/chat/quick-replies        a host's saved replies (Airbnb "quick replies")
- /api/properties/{pid}/host-contact   host card on the listing page: response time, response rate, online, joined

Phone numbers are shared only after the booking is confirmed (like MakeMyTrip / Booking.com), so
enquiries stay on GoBnB and guests are protected from off-platform payment scams.
"""
import time
from datetime import datetime, timedelta, timezone
from statistics import median
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from server import User, db, get_current_user, oid, prop_query, _to_utc

router = APIRouter(prefix="/api")

ONLINE_WINDOW = timedelta(minutes=2)
TYPING_WINDOW = timedelta(seconds=6)
CONTACT_STATUSES = ("confirmed", "completed", "paid", "checked_in")

DEFAULT_QUICK_REPLIES = [
    "Hi! Thanks for your message 😊 Yes, the place is available on your dates.",
    "Check-in is from 12 PM and check-out by 11 AM. Early check-in is possible on request.",
    "Free parking is available at the property.",
    "I'll share the exact location and directions after your booking is confirmed.",
    "Sure, home-cooked meals can be arranged. Let me know your preference.",
    "Thank you for staying with us! Please leave a review when you get a moment 🙏",
]


def now_utc():
    return datetime.now(timezone.utc)


EPOCH = datetime(1970, 1, 1, tzinfo=timezone.utc)


def ts(value) -> datetime:
    """Any stored time (datetime or ISO text) as an aware datetime; bad/missing -> 1970."""
    return _to_utc(value) or EPOCH


def iso(dt):
    if isinstance(dt, datetime):
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.isoformat()
    return dt


def conv_query(cid: str) -> dict:
    return {"$or": [{"id": cid}, {"_id": oid(cid) if len(cid) == 24 else None}]}


async def load_conv(cid: str, user: User) -> dict:
    conv = await db.conversations.find_one(conv_query(cid))
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")
    uid = str(user.id)
    if uid not in (str(conv.get("host_id")), str(conv.get("guest_id"))) and user.role != "super_admin":
        raise HTTPException(status_code=403, detail="Not authorized")
    conv["id"] = conv.get("id") or str(conv["_id"])
    return conv


async def find_user(user_id) -> dict:
    if not user_id:
        return {}
    return await db.users.find_one({"$or": [{"_id": oid(str(user_id))}, {"id": str(user_id)}]}) or {}


async def touch_seen(user: User):
    await db.users.update_one({"_id": oid(str(user.id))}, {"$set": {"last_seen_at": now_utc()}})


def presence(u: dict) -> dict:
    seen = _to_utc(u.get("last_seen_at")) if u.get("last_seen_at") else None
    online = bool(seen and now_utc() - seen < ONLINE_WINDOW)
    return {"online": online, "last_seen": iso(seen) if seen else None}


# ------------------------------------------------------------------ host reply stats

_stats_cache: dict = {}


def response_label(minutes: Optional[float]) -> Optional[str]:
    if minutes is None:
        return None
    if minutes <= 60:
        return "within an hour"
    if minutes <= 180:
        return "within a few hours"
    if minutes <= 24 * 60:
        return "within a day"
    return "in a few days"


async def host_reply_stats(host_id: str) -> dict:
    """Median time to first reply and % of enquiries answered, over the host's last 50 conversations."""
    host_id = str(host_id)
    hit = _stats_cache.get(host_id)
    if hit and time.time() - hit[0] < 600:
        return hit[1]
    convs = await db.conversations.find({"host_id": host_id}, {"id": 1}).sort("created_at", -1).to_list(50)
    delays, asked, answered = [], 0, 0
    for c in convs:
        cid = c.get("id") or str(c["_id"])
        msgs = await db.messages.find({"conversation_id": cid}, {"sender_id": 1, "created_at": 1}).sort("created_at", 1).to_list(60)
        first_guest = next((m for m in msgs if str(m.get("sender_id")) != host_id), None)
        if not first_guest:
            continue
        asked += 1
        t0 = ts(first_guest.get("created_at"))
        reply = next((m for m in msgs if str(m.get("sender_id")) == host_id and ts(m.get("created_at")) >= t0), None)
        if reply:
            answered += 1
            delays.append((ts(reply.get("created_at")) - t0).total_seconds() / 60)
    minutes = round(median(delays), 1) if delays else None
    out = {
        "response_minutes": minutes,
        "response_time": response_label(minutes),
        "response_rate": round(100 * answered / asked) if asked else None,
        "enquiries": asked,
    }
    _stats_cache[host_id] = (time.time(), out)
    return out


def money_text(v):
    try:
        return f"₹{int(round(float(v))):,}"
    except (TypeError, ValueError):
        return None


async def listing_card(property_id) -> Optional[dict]:
    if not property_id:
        return None
    p = await db.properties.find_one(prop_query(str(property_id)))
    if not p:
        return None
    images = p.get("images") or []
    return {
        "id": str(p.get("id") or p["_id"]),
        "title": p.get("title"),
        "image": images[0] if images else None,
        "city": p.get("city") or p.get("location"),
        "price_per_night": p.get("price_per_night"),
        "rating": p.get("rating") or p.get("average_rating"),
        "instant_book": bool(p.get("instant_book")),
    }


async def booking_card(booking_id) -> Optional[dict]:
    if not booking_id:
        return None
    b = await db.bookings.find_one({"$or": [{"id": str(booking_id)}, {"_id": oid(str(booking_id))}]})
    if not b:
        return None
    return {
        "id": str(b.get("id") or b["_id"]),
        "check_in": iso(b.get("check_in")),
        "check_out": iso(b.get("check_out")),
        "guests": b.get("guests") or b.get("num_guests"),
        "status": b.get("status"),
        "payment_status": b.get("payment_status"),
        "total": b.get("total_price"),
        "total_text": money_text(b.get("total_price")),
    }


def phone_digits(phone: Optional[str]) -> Optional[str]:
    if not phone:
        return None
    d = "".join(ch for ch in str(phone) if ch.isdigit())
    if len(d) == 10:
        d = "91" + d
    return d if len(d) >= 11 else None


# ------------------------------------------------------------------ endpoints

@router.get("/chat/inbox")
async def inbox(current_user: User = Depends(get_current_user)):
    uid = str(current_user.id)
    await touch_seen(current_user)
    convs = await db.conversations.find({"$or": [{"host_id": uid}, {"guest_id": uid}]}).to_list(300)
    out = []
    people: dict = {}
    for c in convs:
        cid = c.get("id") or str(c["_id"])
        i_am_host = str(c.get("host_id")) == uid
        other_id = str(c.get("guest_id") if i_am_host else c.get("host_id"))
        if other_id not in people:
            people[other_id] = await find_user(other_id)
        other = people[other_id]
        unread = await db.messages.count_documents({"conversation_id": cid, "sender_id": {"$ne": uid}, "is_read": False})
        b = await booking_card(c.get("booking_id")) if c.get("booking_id") else None
        out.append({
            "id": cid,
            "kind": c.get("kind") or ("booking" if c.get("booking_id") else "inquiry"),
            "my_role": "host" if i_am_host else "guest",
            "other_id": other_id,
            "other_name": (c.get("guest_name") if i_am_host else c.get("host_name")) or other.get("name") or "GoBnB user",
            "other_avatar": other.get("avatar_url"),
            "online": presence(other)["online"],
            "property_id": c.get("property_id"),
            "property_name": c.get("property_name"),
            "property_image": c.get("property_image"),
            "booking": b,
            "last_message": c.get("last_message"),
            "last_message_time": iso(c.get("last_message_time")) or iso(c.get("created_at")),
            "unread_count": unread,
        })
    out.sort(key=lambda x: x["last_message_time"] or "", reverse=True)
    return out


@router.get("/chat/unread")
async def unread_total(current_user: User = Depends(get_current_user)):
    uid = str(current_user.id)
    convs = await db.conversations.find({"$or": [{"host_id": uid}, {"guest_id": uid}]}, {"id": 1}).to_list(500)
    ids = [c.get("id") or str(c["_id"]) for c in convs]
    if not ids:
        return {"unread": 0}
    n = await db.messages.count_documents({"conversation_id": {"$in": ids}, "sender_id": {"$ne": uid}, "is_read": False})
    return {"unread": n}


@router.get("/chat/{cid}/context")
async def chat_context(cid: str, current_user: User = Depends(get_current_user)):
    conv = await load_conv(cid, current_user)
    uid = str(current_user.id)
    i_am_host = str(conv.get("host_id")) == uid
    other_id = str(conv.get("guest_id") if i_am_host else conv.get("host_id"))
    other = await find_user(other_id)
    booking = await booking_card(conv.get("booking_id"))
    contact = None
    if booking and booking.get("status") in CONTACT_STATUSES:
        digits = phone_digits(other.get("phone"))
        if digits:
            contact = {"phone": "+" + digits, "whatsapp": f"https://wa.me/{digits}"}
    stats = await host_reply_stats(conv.get("host_id")) if not i_am_host else None
    me = await find_user(uid)
    joined = _to_utc(other.get("created_at")) if other.get("created_at") else None
    return {
        "id": conv["id"],
        "kind": conv.get("kind") or ("booking" if conv.get("booking_id") else "inquiry"),
        "my_role": "host" if i_am_host else "guest",
        "other": {
            "id": other_id,
            "name": (conv.get("guest_name") if i_am_host else conv.get("host_name")) or other.get("name") or "GoBnB user",
            "avatar": other.get("avatar_url"),
            "role": "guest" if i_am_host else "host",
            "joined_year": joined.year if joined else None,
            "verified": bool(other.get("is_verified") or other.get("phone_verified") or other.get("kyc_verified")),
            **presence(other),
        },
        "host_stats": stats,
        "listing": await listing_card(conv.get("property_id")),
        "booking": booking,
        "contact": contact,
        "quick_replies": (me.get("quick_replies") or DEFAULT_QUICK_REPLIES) if i_am_host else None,
    }


@router.get("/chat/{cid}/poll")
async def poll(cid: str, after: Optional[str] = None, current_user: User = Depends(get_current_user)):
    conv = await load_conv(cid, current_user)
    uid = str(current_user.id)
    await touch_seen(current_user)
    q = {"conversation_id": conv["id"]}
    msgs = await db.messages.find(q).sort("created_at", 1).to_list(1000)
    since = _to_utc(after) if after else None
    new = []
    for m in msgs:
        if since and ts(m.get("created_at")) <= since:
            continue
        m["id"] = m.get("id") or str(m["_id"])
        m.pop("_id", None)
        m["created_at"] = iso(m.get("created_at"))
        new.append(m)
    # Mark what I can now see as read
    await db.messages.update_many({**q, "sender_id": {"$ne": uid}, "is_read": False},
                                  {"$set": {"is_read": True, "read_at": now_utc().isoformat()}})
    read_ids = [m.get("id") or str(m["_id"]) for m in msgs if str(m.get("sender_id")) == uid and m.get("is_read")]
    other_id = str(conv.get("guest_id") if str(conv.get("host_id")) == uid else conv.get("host_id"))
    other = await find_user(other_id)
    typing_at = (conv.get("typing") or {}).get(other_id)
    typing = bool(typing_at and now_utc() - ts(typing_at) < TYPING_WINDOW)
    return {"messages": new, "read_ids": read_ids, "typing": typing, **presence(other), "server_time": now_utc().isoformat()}


@router.post("/chat/{cid}/typing")
async def typing_ping(cid: str, current_user: User = Depends(get_current_user)):
    conv = await load_conv(cid, current_user)
    await touch_seen(current_user)
    await db.conversations.update_one({"_id": conv["_id"]}, {"$set": {f"typing.{current_user.id}": now_utc().isoformat()}})
    return {"ok": True}


class QuickRepliesIn(BaseModel):
    replies: List[str] = Field(default_factory=list, max_length=20)


@router.get("/chat/quick-replies")
async def get_quick_replies(current_user: User = Depends(get_current_user)):
    me = await find_user(str(current_user.id))
    return {"replies": me.get("quick_replies") or DEFAULT_QUICK_REPLIES}


@router.put("/chat/quick-replies")
async def save_quick_replies(data: QuickRepliesIn, current_user: User = Depends(get_current_user)):
    replies = [r.strip()[:500] for r in data.replies if r and r.strip()][:20]
    await db.users.update_one({"_id": oid(str(current_user.id))}, {"$set": {"quick_replies": replies}})
    return {"replies": replies or DEFAULT_QUICK_REPLIES}


@router.get("/properties/{property_id}/host-contact")
async def host_contact(property_id: str):
    p = await db.properties.find_one(prop_query(property_id))
    if not p or not p.get("host_id"):
        raise HTTPException(status_code=404, detail="Listing not found")
    host = await find_user(p.get("host_id"))
    stats = await host_reply_stats(p.get("host_id"))
    listings = await db.properties.count_documents({"host_id": str(p.get("host_id")), "is_approved": True})
    joined = _to_utc(host.get("created_at")) if host.get("created_at") else None
    from stay_extras import star_host
    return {
        "host_id": str(p.get("host_id")),
        "star_host": await star_host(p.get("host_id")),
        "name": host.get("name") or "Your host",
        "avatar": host.get("avatar_url"),
        "joined_year": joined.year if joined else None,
        "listings": listings,
        "verified": bool(host.get("is_verified") or host.get("phone_verified") or host.get("kyc_verified")),
        **presence(host),
        **stats,
    }
