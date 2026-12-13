"""
Offers, coupons and GoBnB Rewards (inspired by MakeMyTrip/Agoda coupons, MMTBLACK / Agoda VIP / Booking Genius).

- Coupons live in db.coupons (seeded once with a few launch offers; admin can add, switch off, delete).
- A guest applies a coupon or GoCoins to an UNPAID booking at checkout. The discount comes off what the
  guest pays (total_price). It is funded by GoBnB, so the host payout never changes (0% commission stays).
- GoBnB Rewards: tiers by completed paid stays (Explorer, Silver, Gold, Platinum). Every paid stay earns
  GoCoins (1 coin = Rs 1) at the tier's rate; new members get a welcome bonus. Coins are derived from
  bookings (no separate ledger), so they can never drift from what really happened.
"""
import math
import re
import uuid
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from server import User, db, get_current_user
from features import find_booking, booking_key, money

router = APIRouter(prefix="/api")

ADMIN_ROLES = ("super_admin", "admin")

# ------------------------------------------------------------------ settings

REWARDS_DEFAULTS = {
    "enabled": True,
    "welcome_coins": 250,        # one-time bonus for every member
    "max_redeem": 1000,          # most coins one booking can use
    "max_redeem_percent": 25,    # and never more than this % of the booking total
}

TIERS = [
    # key, name, min completed stays, coin earn % of stay price, perks
    {"key": "explorer", "name": "Explorer", "min_stays": 0, "earn_percent": 2, "color": "stone",
     "perks": ["2% back as GoCoins on every stay", "Welcome bonus GoCoins", "Member-only offers"]},
    {"key": "silver", "name": "Silver", "min_stays": 2, "earn_percent": 3, "color": "slate",
     "perks": ["3% back as GoCoins", "Priority chat support", "Early access to sales"]},
    {"key": "gold", "name": "Gold", "min_stays": 5, "earn_percent": 4, "color": "amber",
     "perks": ["4% back as GoCoins", "GOLD12: extra 12% off (up to Rs 2,000)", "Free early check-in on request"]},
    {"key": "platinum", "name": "Platinum", "min_stays": 10, "earn_percent": 5, "color": "violet",
     "perks": ["5% back as GoCoins", "All Gold perks", "Dedicated trip manager"]},
]
TIER_ORDER = [t["key"] for t in TIERS]

DEFAULT_COUPONS = [
    {"code": "WELCOME15", "title": "15% off your first stay", "kind": "percent", "value": 15, "max_discount": 1500,
     "min_amount": 0, "min_nights": 1, "first_booking_only": True, "weekend_only": False, "min_tier": None,
     "description": "New to GoBnB? Save 15% (up to ₹1,500) on your first booking.", "theme": "orange"},
    {"code": "GOBNB10", "title": "10% off any stay", "kind": "percent", "value": 10, "max_discount": 1000,
     "min_amount": 3000, "min_nights": 1, "first_booking_only": False, "weekend_only": False, "min_tier": None,
     "description": "Flat 10% off (up to ₹1,000) on stays above ₹3,000.", "theme": "rose"},
    {"code": "LONGSTAY", "title": "₹1,000 off 4+ nights", "kind": "flat", "value": 1000, "max_discount": 1000,
     "min_amount": 4000, "min_nights": 4, "first_booking_only": False, "weekend_only": False, "min_tier": None,
     "description": "Staying longer? Get ₹1,000 off when you book 4 nights or more.", "theme": "emerald"},
    {"code": "WEEKEND8", "title": "8% off weekend getaways", "kind": "percent", "value": 8, "max_discount": 800,
     "min_amount": 0, "min_nights": 1, "first_booking_only": False, "weekend_only": True, "min_tier": None,
     "description": "Stays that include a Friday or Saturday night get 8% off (up to ₹800).", "theme": "sky"},
    {"code": "GOLD12", "title": "Gold members: extra 12% off", "kind": "percent", "value": 12, "max_discount": 2000,
     "min_amount": 0, "min_nights": 1, "first_booking_only": False, "weekend_only": False, "min_tier": "gold",
     "description": "GoBnB Rewards Gold and Platinum members save 12% (up to ₹2,000).", "theme": "amber"},
]


async def rewards_settings() -> dict:
    doc = await db.settings.find_one({"_id": "rewards"}) or {}
    return {**REWARDS_DEFAULTS, **{k: v for k, v in doc.items() if k in REWARDS_DEFAULTS}}


async def seed_coupons_once():
    if await db.settings.find_one({"_id": "coupons_seeded"}):
        return
    now = datetime.now(timezone.utc).isoformat()
    for c in DEFAULT_COUPONS:
        if not await db.coupons.find_one({"code": c["code"]}):
            await db.coupons.insert_one({**c, "id": str(uuid.uuid4()), "active": True, "valid_until": None,
                                         "usage_limit": None, "created_at": now})
    await db.settings.update_one({"_id": "coupons_seeded"}, {"$set": {"at": now}}, upsert=True)


def _clean(c: dict) -> dict:
    c = dict(c)
    c.pop("_id", None)
    return c


def _to_utc(v):
    if v is None:
        return None
    if isinstance(v, str):
        try:
            v = datetime.fromisoformat(v.replace("Z", "+00:00"))
        except ValueError:
            return None
    return v if v.tzinfo else v.replace(tzinfo=timezone.utc)


# ------------------------------------------------------------------ rewards

async def member_status(user_id: str) -> dict:
    """Tier, completed stays and GoCoins balance for a guest."""
    s = await rewards_settings()
    paid = await db.bookings.find({"guest_id": user_id, "payment_status": "paid"},
                                  {"status": 1, "subtotal": 1, "total_price": 1, "coins_used": 1,
                                   "check_out": 1}).to_list(2000)
    live = [b for b in paid if b.get("status") not in ("cancelled", "rejected", "declined")]
    now = datetime.now(timezone.utc)
    completed = [b for b in live if b.get("status") == "completed"
                 or (b.get("status") == "confirmed" and (_to_utc(b.get("check_out")) or now) <= now)]
    stays = len(completed)
    tier = TIERS[0]
    for t in TIERS:
        if stays >= t["min_stays"]:
            tier = t
    nxt = next((t for t in TIERS if t["min_stays"] > stays), None)
    # Coins are earned once a stay is completed; upcoming stays show as "pending".
    spend = sum(float(b.get("subtotal") or b.get("total_price") or 0) for b in completed)
    earned = math.floor(spend * tier["earn_percent"] / 100)
    welcome = int(s["welcome_coins"]) if s["enabled"] else 0
    spent = sum(int(b.get("coins_used") or 0) for b in live)  # a cancelled booking gives its coins back
    # Coins held by unpaid bookings that are still open (so they can't be used twice).
    held_docs = await db.bookings.find({"guest_id": user_id, "payment_status": {"$ne": "paid"},
                                        "coins_used": {"$gt": 0}, "status": {"$in": ["pending", "confirmed"]}},
                                       {"coins_used": 1}).to_list(200)
    held = sum(int(b.get("coins_used") or 0) for b in held_docs)
    from stay_extras import referral_coins
    referral = (await referral_coins(user_id))["total"] if s["enabled"] else 0
    balance = max(0, welcome + earned + referral - spent - held) if s["enabled"] else 0
    return {
        "enabled": s["enabled"],
        "tier": {k: tier[k] for k in ("key", "name", "earn_percent", "color", "perks")},
        "next_tier": ({"key": nxt["key"], "name": nxt["name"], "stays_needed": nxt["min_stays"] - stays,
                       "min_stays": nxt["min_stays"]} if nxt else None),
        "completed_stays": stays,
        "upcoming_stays": len(live) - stays,
        "coins": {"balance": balance, "welcome": welcome, "earned": earned, "referral": referral, "spent": spent, "held": held,
                  "pending": math.floor(sum(float(b.get("subtotal") or 0) for b in live if b not in completed)
                                        * tier["earn_percent"] / 100)},
        "tiers": TIERS,
        "settings": {"max_redeem": s["max_redeem"], "max_redeem_percent": s["max_redeem_percent"]},
    }


@router.get("/rewards/me")
async def my_rewards(current_user: User = Depends(get_current_user)):
    return await member_status(str(current_user.id))


@router.get("/rewards/program")
async def rewards_program():
    s = await rewards_settings()
    return {"enabled": s["enabled"], "welcome_coins": s["welcome_coins"], "tiers": TIERS}


# ------------------------------------------------------------------ coupons

def _has_weekend_night(booking: dict) -> bool:
    ci = _to_utc(booking.get("check_in"))
    nights = int(booking.get("nights") or 1)
    if not ci:
        return False
    return any((ci + timedelta(days=i)).weekday() in (4, 5) for i in range(nights))  # Fri, Sat nights


async def _coupon_check(c: dict, booking: dict, user_id: str, tier_key: str) -> tuple:
    """(eligible, reason, saving) for coupon c on booking."""
    base = float(booking.get("subtotal") or 0)
    if not c.get("active", True):
        return False, "This offer has ended", 0.0
    until = _to_utc(c.get("valid_until"))
    if until and until < datetime.now(timezone.utc):
        return False, "This offer has expired", 0.0
    if c.get("usage_limit"):
        used = await db.bookings.count_documents({"coupon_code": c["code"], "payment_status": "paid"})
        if used >= c["usage_limit"]:
            return False, "This offer is fully used", 0.0
    if int(booking.get("nights") or 1) < int(c.get("min_nights") or 1):
        return False, f"Valid on {c['min_nights']}+ night stays", 0.0
    if base < float(c.get("min_amount") or 0):
        return False, f"Valid on stays above ₹{int(c['min_amount']):,}", 0.0
    if c.get("weekend_only") and not _has_weekend_night(booking):
        return False, "Valid when your stay includes a Friday or Saturday night", 0.0
    if c.get("min_tier") and TIER_ORDER.index(tier_key) < TIER_ORDER.index(c["min_tier"]):
        return False, f"For GoBnB Rewards {c['min_tier'].title()} members and above", 0.0
    others = {"guest_id": user_id, "payment_status": "paid", "_id": {"$ne": booking["_id"]}}
    if c.get("first_booking_only") and await db.bookings.find_one(others, {"_id": 1}):
        return False, "Only for your first GoBnB booking", 0.0
    if await db.bookings.find_one({**others, "coupon_code": c["code"]}, {"_id": 1}):
        return False, "You have already used this code", 0.0
    if c.get("kind") == "flat":
        saving = float(c.get("value") or 0)
    else:
        saving = base * float(c.get("value") or 0) / 100
    if c.get("max_discount"):
        saving = min(saving, float(c["max_discount"]))
    return True, "", money(min(saving, base))


async def _recalc(booking: dict, coupon: Optional[dict], coupon_saving: float, coins: int) -> dict:
    gross = money(float(booking.get("subtotal") or 0) + float(booking.get("service_fee") or 0))
    coupon_saving = money(min(coupon_saving, gross - 1))
    coins = int(max(0, min(coins, math.floor(gross - coupon_saving - 1))))
    total = money(gross - coupon_saving - coins)
    upd = {"coupon_code": coupon["code"] if coupon else None, "coupon_title": coupon["title"] if coupon else None,
           "coupon_discount": coupon_saving if coupon else 0.0, "coins_used": coins, "total_price": total,
           "price_before_offers": gross}
    await db.bookings.update_one(booking_key(booking), {"$set": upd})
    booking.update(upd)
    return booking


async def _own_unpaid(booking_id: str, user: User) -> dict:
    booking = await find_booking(booking_id)
    if not booking or booking.get("guest_id") != str(user.id):
        raise HTTPException(status_code=404, detail="Booking not found")
    if booking.get("payment_status") == "paid":
        raise HTTPException(status_code=400, detail="This booking is already paid")
    if booking.get("status") not in ("pending", "confirmed"):
        raise HTTPException(status_code=400, detail="This booking can no longer be changed")
    if booking.get("subtotal") is None:
        from features import _ensure_breakdown
        booking = await _ensure_breakdown(booking)
    return booking


def _summary(booking: dict) -> dict:
    return {"id": str(booking["_id"]), "coupon_code": booking.get("coupon_code"),
            "coupon_title": booking.get("coupon_title"), "coupon_discount": booking.get("coupon_discount") or 0,
            "coins_used": booking.get("coins_used") or 0, "total_price": booking.get("total_price"),
            "price_before_offers": booking.get("price_before_offers")
            or money(float(booking.get("subtotal") or 0) + float(booking.get("service_fee") or 0))}


@router.get("/offers")
async def public_offers():
    """Offers for the home page / deals page (active, not tier-only first)."""
    now = datetime.now(timezone.utc)
    items = [_clean(c) for c in await db.coupons.find({"active": True}).to_list(100)
             if not (_to_utc(c.get("valid_until")) and _to_utc(c.get("valid_until")) < now)]
    items.sort(key=lambda c: (bool(c.get("min_tier")), not c.get("first_booking_only"), -float(c.get("value") or 0)))
    s = await rewards_settings()
    return {"offers": items, "welcome_coins": s["welcome_coins"] if s["enabled"] else 0}


@router.get("/bookings/{booking_id}/offers")
async def booking_offers(booking_id: str, current_user: User = Depends(get_current_user)):
    booking = await _own_unpaid(booking_id, current_user)
    member = await member_status(str(current_user.id))
    out = []
    for c in await db.coupons.find({"active": True}).to_list(100):
        ok, reason, saving = await _coupon_check(c, booking, str(current_user.id), member["tier"]["key"])
        out.append({**_clean(c), "eligible": ok, "reason": reason, "saving": saving})
    out.sort(key=lambda x: (not x["eligible"], -x["saving"]))
    s = await rewards_settings()
    gross = float(booking.get("subtotal") or 0) + float(booking.get("service_fee") or 0)
    own = int(booking.get("coins_used") or 0)
    usable = 0
    if member["enabled"]:
        usable = int(min(member["coins"]["balance"] + own, s["max_redeem"],
                         math.floor(gross * s["max_redeem_percent"] / 100)))
    return {"coupons": out, "booking": _summary(booking),
            "rewards": {"enabled": member["enabled"], "balance": member["coins"]["balance"] + own,
                        "usable": max(usable, 0), "tier": member["tier"]}}


class CouponApply(BaseModel):
    code: str = Field(min_length=2, max_length=30)


@router.post("/bookings/{booking_id}/coupon")
async def apply_coupon(booking_id: str, data: CouponApply, current_user: User = Depends(get_current_user)):
    booking = await _own_unpaid(booking_id, current_user)
    code = re.sub(r"\s+", "", data.code).upper()
    c = await db.coupons.find_one({"code": code})
    if not c:
        raise HTTPException(status_code=404, detail="This coupon code is not valid")
    member = await member_status(str(current_user.id))
    ok, reason, saving = await _coupon_check(c, booking, str(current_user.id), member["tier"]["key"])
    if not ok:
        raise HTTPException(status_code=400, detail=reason)
    booking = await _recalc(booking, c, saving, int(booking.get("coins_used") or 0))
    return _summary(booking)


@router.delete("/bookings/{booking_id}/coupon")
async def remove_coupon(booking_id: str, current_user: User = Depends(get_current_user)):
    booking = await _own_unpaid(booking_id, current_user)
    booking = await _recalc(booking, None, 0, int(booking.get("coins_used") or 0))
    return _summary(booking)


class CoinsApply(BaseModel):
    use: bool = True


@router.post("/bookings/{booking_id}/coins")
async def use_coins(booking_id: str, data: CoinsApply, current_user: User = Depends(get_current_user)):
    booking = await _own_unpaid(booking_id, current_user)
    coins = 0
    if data.use:
        info = await booking_offers(booking_id, current_user)
        coins = info["rewards"]["usable"]
        if coins <= 0:
            raise HTTPException(status_code=400, detail="You have no GoCoins to use yet")
    c = await db.coupons.find_one({"code": booking.get("coupon_code")}) if booking.get("coupon_code") else None
    booking = await _recalc(booking, c, float(booking.get("coupon_discount") or 0) if c else 0, coins)
    return _summary(booking)


# ------------------------------------------------------------------ admin

def _admin(user: User):
    if user.role not in ADMIN_ROLES:
        raise HTTPException(status_code=403, detail="Admin access required")
    from server import has_perm
    if not has_perm(user, "payouts"):
        raise HTTPException(status_code=403, detail="You do not have access to offers. Ask the super admin.")


class CouponIn(BaseModel):
    code: str = Field(min_length=3, max_length=20)
    title: str = Field(min_length=3, max_length=80)
    description: str = ""
    kind: str = Field(default="percent", pattern="^(percent|flat)$")
    value: float = Field(gt=0)
    max_discount: Optional[float] = None
    min_amount: float = 0
    min_nights: int = 1
    first_booking_only: bool = False
    weekend_only: bool = False
    min_tier: Optional[str] = None
    valid_until: Optional[str] = None
    usage_limit: Optional[int] = None
    theme: str = "orange"
    active: bool = True


@router.get("/admin/coupons")
async def admin_coupons(current_user: User = Depends(get_current_user)):
    _admin(current_user)
    items = [_clean(c) for c in await db.coupons.find().sort("created_at", -1).to_list(500)]
    for c in items:
        paid = await db.bookings.find({"coupon_code": c["code"], "payment_status": "paid"},
                                      {"coupon_discount": 1}).to_list(5000)
        c["used"] = len(paid)
        c["total_discount"] = money(sum(float(b.get("coupon_discount") or 0) for b in paid))
    return {"coupons": items, "rewards": await rewards_settings()}


@router.post("/admin/coupons")
async def admin_create_coupon(data: CouponIn, current_user: User = Depends(get_current_user)):
    _admin(current_user)
    code = re.sub(r"[^A-Z0-9]", "", data.code.upper())
    if len(code) < 3:
        raise HTTPException(status_code=400, detail="Code needs at least 3 letters or numbers")
    if data.kind == "percent" and data.value > 90:
        raise HTTPException(status_code=400, detail="Percent off can be at most 90")
    if data.min_tier and data.min_tier not in TIER_ORDER:
        raise HTTPException(status_code=400, detail="Unknown rewards tier")
    doc = {**data.model_dump(), "code": code}
    existing = await db.coupons.find_one({"code": code})
    if existing:
        await db.coupons.update_one({"code": code}, {"$set": doc})
    else:
        await db.coupons.insert_one({**doc, "id": str(uuid.uuid4()),
                                     "created_at": datetime.now(timezone.utc).isoformat()})
    return _clean(await db.coupons.find_one({"code": code}))


@router.post("/admin/coupons/{code}/toggle")
async def admin_toggle_coupon(code: str, current_user: User = Depends(get_current_user)):
    _admin(current_user)
    c = await db.coupons.find_one({"code": code.upper()})
    if not c:
        raise HTTPException(status_code=404, detail="Coupon not found")
    await db.coupons.update_one({"_id": c["_id"]}, {"$set": {"active": not c.get("active", True)}})
    return {"code": c["code"], "active": not c.get("active", True)}


@router.delete("/admin/coupons/{code}")
async def admin_delete_coupon(code: str, current_user: User = Depends(get_current_user)):
    _admin(current_user)
    await db.coupons.delete_one({"code": code.upper()})
    return {"ok": True}


class RewardsIn(BaseModel):
    enabled: bool = True
    welcome_coins: int = Field(default=250, ge=0, le=5000)
    max_redeem: int = Field(default=1000, ge=0, le=20000)
    max_redeem_percent: int = Field(default=25, ge=0, le=90)


@router.post("/admin/rewards/settings")
async def admin_rewards_settings(data: RewardsIn, current_user: User = Depends(get_current_user)):
    _admin(current_user)
    await db.settings.update_one({"_id": "rewards"}, {"$set": data.model_dump()}, upsert=True)
    return await rewards_settings()
