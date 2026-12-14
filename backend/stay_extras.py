"""
Features that close gaps with MakeMyTrip / Goibibo / OYO / Agoda / Airbnb:

- Map coordinates for every search result (listing pin, else the city centre with a small offset),
  so search can show a map view like Airbnb / Agoda.
- "Star Host" badge (like Airbnb Superhost / Agoda top-rated): great ratings + fast replies.
- Wishlist price-drop alerts (Agoda / Booking.com price alerts): the price when saved is kept;
  a job notifies the guest when it drops 5% or more.
- Refer & earn (MakeMyTrip / Airbnb referrals): every user gets a code. A new user who signs up with it
  gets bonus GoCoins at once; the friend who invited them gets coins after that first paid booking.
"""
import asyncio
import hashlib
import logging
import secrets
import time
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from server import User, db, get_current_user, oid, prop_query, _to_utc

router = APIRouter(prefix="/api")
log = logging.getLogger("stay_extras")

REFERRAL_NEW_USER_COINS = 200
REFERRAL_INVITER_COINS = 300
REFERRAL_MAX_INVITER_REWARDS = 50
PRICE_DROP_MIN_PERCENT = 5

# Approximate centre of popular places (lat, lng): used to place listings without a map pin.
CITY_COORDS = {
    "goa": (15.4909, 73.8278), "panaji": (15.4909, 73.8278), "calangute": (15.5439, 73.7553), "anjuna": (15.5733, 73.7407),
    "manali": (32.2432, 77.1892), "shimla": (31.1048, 77.1734), "jaipur": (26.9124, 75.7873), "udaipur": (24.5854, 73.7125),
    "delhi": (28.6139, 77.2090), "new delhi": (28.6139, 77.2090), "mumbai": (19.0760, 72.8777), "bengaluru": (12.9716, 77.5946),
    "bangalore": (12.9716, 77.5946), "rishikesh": (30.0869, 78.2676), "kerala": (10.8505, 76.2711), "coorg": (12.3375, 75.8069),
    "munnar": (10.0889, 77.0595), "alappuzha": (9.4981, 76.3388), "alleppey": (9.4981, 76.3388), "ooty": (11.4102, 76.6950),
    "kodaikanal": (10.2381, 77.4892), "mussoorie": (30.4598, 78.0644), "nainital": (29.3919, 79.4542), "dharamshala": (32.2190, 76.3234),
    "mcleod ganj": (32.2427, 76.3213), "kasol": (32.0100, 77.3150), "kasauli": (30.8987, 76.9655), "dalhousie": (32.5387, 75.9710),
    "agra": (27.1767, 78.0081), "varanasi": (25.3176, 82.9739), "jodhpur": (26.2389, 73.0243), "jaisalmer": (26.9157, 70.9083),
    "pushkar": (26.4897, 74.5511), "mount abu": (24.5926, 72.7156), "amritsar": (31.6340, 74.8723), "chandigarh": (30.7333, 76.7794),
    "leh": (34.1526, 77.5771), "ladakh": (34.1526, 77.5771), "srinagar": (34.0837, 74.7973), "gulmarg": (34.0484, 74.3805),
    "darjeeling": (27.0360, 88.2627), "gangtok": (27.3389, 88.6065), "shillong": (25.5788, 91.8933), "kolkata": (22.5726, 88.3639),
    "chennai": (13.0827, 80.2707), "pondicherry": (11.9416, 79.8083), "puducherry": (11.9416, 79.8083), "hyderabad": (17.3850, 78.4867),
    "pune": (18.5204, 73.8567), "lonavala": (18.7546, 73.4062), "mahabaleshwar": (17.9307, 73.6477), "alibaug": (18.6414, 72.8722),
    "hampi": (15.3350, 76.4600), "gokarna": (14.5479, 74.3188), "mysore": (12.2958, 76.6394), "mysuru": (12.2958, 76.6394),
    "wayanad": (11.6854, 76.1320), "kochi": (9.9312, 76.2673), "varkala": (8.7379, 76.7163), "kovalam": (8.4004, 76.9787),
    "andaman": (11.6234, 92.7265), "port blair": (11.6234, 92.7265), "ahmedabad": (23.0225, 72.5714), "kutch": (23.7337, 69.8597),
    "auli": (30.5285, 79.5664), "lansdowne": (29.8377, 78.6871), "jim corbett": (29.5300, 78.7747), "spiti": (32.2461, 78.0349),
    "khajuraho": (24.8318, 79.9199), "bhopal": (23.2599, 77.4126), "indore": (22.7196, 75.8577), "ranthambore": (26.0173, 76.5026),
}


def _jitter(key: str, spread: float = 0.035):
    h = hashlib.md5(key.encode()).digest()
    return ((h[0] / 255) - 0.5) * spread, ((h[1] / 255) - 0.5) * spread


def coords_for(p: dict):
    """(lat, lng, exact) for a property: its own pin, else the centre of the first known place in its address."""
    lat, lng = p.get("latitude"), p.get("longitude")
    if isinstance(lat, (int, float)) and isinstance(lng, (int, float)) and (lat or lng):
        return float(lat), float(lng), True
    text = " ".join(str(p.get(k) or "") for k in ("city", "location", "title")).lower()
    best = None
    for name, c in CITY_COORDS.items():
        i = text.find(name)
        if i >= 0 and (best is None or i < best[0]):
            best = (i, c)
    if not best:
        return None
    dy, dx = _jitter(str(p.get("id") or p.get("_id") or p.get("title")))
    return best[1][0] + dy, best[1][1] + dx, False


# ------------------------------------------------------------------ Star Host

_star_cache: dict = {}


async def star_host(host_id: str) -> bool:
    """Star Host: rating 4.7+ over 3+ reviews across the host's listings, and (once there are 3+ enquiries)
    replies to 90%+ of them. Cached 10 minutes per host."""
    host_id = str(host_id or "")
    if not host_id:
        return False
    hit = _star_cache.get(host_id)
    if hit and time.time() - hit[0] < 600:
        return hit[1]
    props = await db.properties.find({"host_id": host_id, "is_approved": True}, {"rating_avg": 1, "review_count": 1}).to_list(200)
    reviews = sum(int(p.get("review_count") or 0) for p in props)
    weighted = sum(float(p.get("rating_avg") or 0) * int(p.get("review_count") or 0) for p in props)
    ok = reviews >= 3 and weighted / reviews >= 4.7
    if ok:
        from messaging import host_reply_stats
        stats = await host_reply_stats(host_id)
        if stats.get("enquiries", 0) >= 3 and (stats.get("response_rate") or 0) < 90:
            ok = False
    _star_cache[host_id] = (time.time(), ok)
    return ok


async def decorate_results(rows: list) -> list:
    """Add map_lat/map_lng/map_exact and star_host to search results (in place)."""
    for p in rows:
        c = coords_for(p)
        if c:
            p["map_lat"], p["map_lng"], p["map_exact"] = round(c[0], 5), round(c[1], 5), c[2]
        p["star_host"] = await star_host(p.get("host_id"))
    return rows


@router.get("/hosts/{host_id}/badges")
async def host_badges(host_id: str):
    return {"star_host": await star_host(host_id)}


# ------------------------------------------------------------------ price-drop alerts

async def remember_saved_price(user_id: str, property_id: str):
    p = await db.properties.find_one(prop_query(property_id), {"price_per_night": 1})
    if p and p.get("price_per_night"):
        await db.wishlists.update_one({"user_id": user_id, "property_id": property_id, "saved_price": {"$exists": False}},
                                      {"$set": {"saved_price": float(p["price_per_night"])}})


async def price_drops_for(user_id: str) -> dict:
    """{property_id: {saved_price, price, drop, drop_percent}} for saved stays that are cheaper now."""
    out = {}
    rows = await db.wishlists.find({"user_id": user_id, "saved_price": {"$gt": 0}}).to_list(1000)
    for r in rows:
        p = await db.properties.find_one(prop_query(r["property_id"]), {"price_per_night": 1})
        if not p or not p.get("price_per_night"):
            continue
        now_price, was = float(p["price_per_night"]), float(r["saved_price"])
        if now_price < was:
            out[r["property_id"]] = {"saved_price": was, "price": now_price, "drop": round(was - now_price),
                                     "drop_percent": round(100 * (was - now_price) / was)}
    return out


@router.get("/wishlist/price-drops")
async def my_price_drops(current_user: User = Depends(get_current_user)):
    return await price_drops_for(str(current_user.id))


async def price_alert_pass() -> int:
    """Notify guests once per new low price when a saved stay gets 5%+ cheaper."""
    from features import notify
    sent = 0
    async for r in db.wishlists.find({"saved_price": {"$gt": 0}}):
        p = await db.properties.find_one(prop_query(r["property_id"]), {"price_per_night": 1, "title": 1})
        if not p or not p.get("price_per_night"):
            continue
        now_price, was = float(p["price_per_night"]), float(r["saved_price"])
        last_alert = float(r.get("alerted_price") or was)
        if now_price <= was * (1 - PRICE_DROP_MIN_PERCENT / 100) and now_price < last_alert:
            pct = round(100 * (was - now_price) / was)
            await notify(r["user_id"], "price_drop", f"Price drop: {p.get('title', 'a stay you saved')}",
                         f"Now ₹{int(now_price):,}/night, {pct}% less than when you saved it. Book before it goes up!",
                         f"/properties/{r['property_id']}", email=True)
            await db.wishlists.update_one({"_id": r["_id"]}, {"$set": {"alerted_price": now_price}})
            sent += 1
    return sent


async def _price_alert_loop():
    await asyncio.sleep(120)
    while True:
        try:
            n = await price_alert_pass()
            if n:
                log.info(f"price alerts sent: {n}")
        except Exception as e:  # never let the loop die
            log.warning(f"price alert job: {e}")
        await asyncio.sleep(6 * 3600)


async def tag_demo_listings_once():
    """Give the sample listings the new stay tags once, so the new filters show results on a fresh site."""
    if await db.settings.find_one({"_id": "demo_stay_tags"}):
        return
    n = 0
    async for p in db.properties.find({"is_demo": True}).sort("created_at", 1):
        await db.properties.update_one({"_id": p["_id"]}, {"$set": {
            "couple_friendly": True, "local_id_accepted": n % 2 == 0, "pets_allowed": n % 3 == 0, "child_friendly": True}})
        n += 1
    await db.settings.update_one({"_id": "demo_stay_tags"}, {"$set": {"at": datetime.now(timezone.utc), "count": n}}, upsert=True)


async def tag_demo_payment_options_once():
    """Sample listings: some offer pay-part-now and day use, so those options can be tried on a fresh site."""
    if await db.settings.find_one({"_id": "demo_stay_tags_v2"}):
        return
    n = 0
    async for p in db.properties.find({"is_demo": True}).sort("created_at", 1):
        upd = {"part_payment": n % 2 == 1}
        if n % 3 != 2:
            upd.update(day_use=True, day_use_hours="11:00-17:00",
                       day_use_price=float(round(float(p.get("price_per_night") or 2000) * 0.55 / 50) * 50))
        await db.properties.update_one({"_id": p["_id"]}, {"$set": upd})
        n += 1
    await db.settings.update_one({"_id": "demo_stay_tags_v2"}, {"$set": {"at": datetime.now(timezone.utc), "count": n}}, upsert=True)


async def start_extra_jobs():
    for job in (tag_demo_listings_once, tag_demo_payment_options_once):
        try:
            await job()
        except Exception as e:
            log.warning(f"{job.__name__}: {e}")
    asyncio.create_task(_price_alert_loop())


# ------------------------------------------------------------------ refer & earn

def _new_code(name: str) -> str:
    letters = "".join(ch for ch in (name or "GOBNB").upper() if ch.isalpha())[:5] or "GOBNB"
    return f"{letters}{secrets.randbelow(9000) + 1000}"


async def my_code(user: User) -> str:
    u = await db.users.find_one({"_id": oid(str(user.id))}, {"referral_code": 1})
    if u and u.get("referral_code"):
        return u["referral_code"]
    for _ in range(10):
        code = _new_code(user.name)
        if not await db.users.find_one({"referral_code": code}):
            await db.users.update_one({"_id": oid(str(user.id))}, {"$set": {"referral_code": code}})
            return code
    raise HTTPException(status_code=500, detail="Could not create a referral code")


async def referral_coins(user_id: str) -> dict:
    """GoCoins from referrals: bonus for joining with a code + coins for each invited friend who booked."""
    joined = await db.referrals.find_one({"referee_id": user_id})
    bonus = REFERRAL_NEW_USER_COINS if joined else 0
    invited = await db.referrals.find({"referrer_id": user_id}).to_list(500)
    booked = 0
    for r in invited:
        if await db.bookings.find_one({"guest_id": r["referee_id"], "payment_status": "paid",
                                       "status": {"$nin": ["cancelled", "rejected", "declined"]}}, {"_id": 1}):
            booked += 1
    earned = min(booked, REFERRAL_MAX_INVITER_REWARDS) * REFERRAL_INVITER_COINS
    return {"joined_bonus": bonus, "invited": len(invited), "friends_booked": booked, "earned": earned, "total": bonus + earned}


@router.get("/referrals/me")
async def referrals_me(current_user: User = Depends(get_current_user)):
    code = await my_code(current_user)
    stats = await referral_coins(str(current_user.id))
    return {"code": code, "new_user_coins": REFERRAL_NEW_USER_COINS, "inviter_coins": REFERRAL_INVITER_COINS, **stats}


class ClaimIn(BaseModel):
    code: str = Field(min_length=3, max_length=20)


@router.post("/referrals/claim")
async def claim_referral(data: ClaimIn, current_user: User = Depends(get_current_user)):
    uid = str(current_user.id)
    if await db.referrals.find_one({"referee_id": uid}):
        raise HTTPException(status_code=400, detail="You have already used a referral code")
    me = await db.users.find_one({"_id": oid(uid)}, {"created_at": 1, "referral_code": 1})
    created = _to_utc((me or {}).get("created_at"))
    if created and datetime.now(timezone.utc) - created > timedelta(days=7):
        raise HTTPException(status_code=400, detail="Referral codes can be used only within 7 days of signing up")
    if await db.bookings.find_one({"guest_id": uid, "payment_status": "paid"}, {"_id": 1}):
        raise HTTPException(status_code=400, detail="Referral codes are for new travellers before their first booking")
    code = data.code.strip().upper()
    inviter = await db.users.find_one({"referral_code": code}, {"_id": 1, "name": 1})
    if not inviter:
        raise HTTPException(status_code=404, detail="This referral code is not valid")
    if str(inviter["_id"]) == uid:
        raise HTTPException(status_code=400, detail="You can't use your own code")
    await db.referrals.insert_one({"referrer_id": str(inviter["_id"]), "referee_id": uid, "code": code,
                                   "created_at": datetime.now(timezone.utc).isoformat()})
    from features import notify
    await notify(str(inviter["_id"]), "referral", f"{current_user.name} joined with your code 🎉",
                 f"You'll get {REFERRAL_INVITER_COINS} GoCoins when they make their first booking.", "/dashboard?view=rewards", email=False)
    return {"ok": True, "coins": REFERRAL_NEW_USER_COINS, "inviter": inviter.get("name")}


# ------------------------------------------------------------------ share a wishlist

@router.post("/wishlist-share")
async def share_wishlist(current_user: User = Depends(get_current_user)):
    """A private link anyone can open to see this user's saved stays (plan a trip with friends / family)."""
    u = await db.users.find_one({"_id": oid(str(current_user.id))}, {"wishlist_share_token": 1})
    token = (u or {}).get("wishlist_share_token")
    if not token:
        token = secrets.token_urlsafe(9)
        await db.users.update_one({"_id": oid(str(current_user.id))}, {"$set": {"wishlist_share_token": token}})
    return {"token": token, "path": f"/saved/{token}"}


@router.get("/wishlists/shared/{token}")
async def shared_wishlist(token: str):
    if len(token) < 8:
        raise HTTPException(status_code=404, detail="This list is not available")
    owner = await db.users.find_one({"wishlist_share_token": token}, {"name": 1})
    if not owner:
        raise HTTPException(status_code=404, detail="This list is not available")
    from features import clean
    from ai_pricing import apply_public_price
    rows = await db.wishlists.find({"user_id": str(owner["_id"])}).sort("created_at", -1).to_list(200)
    out = []
    for w in rows:
        p = await db.properties.find_one(prop_query(w["property_id"]))
        if p and p.get("is_approved"):
            await apply_public_price(p)
            p["id"] = str(p["_id"])
            out.append(clean(p))
    await decorate_results(out)
    first = (owner.get("name") or "A friend").split()[0]
    return {"owner": first, "items": out}
