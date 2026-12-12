"""GoBnB AI Pricing: a listing's nightly price follows demand, inside the host's min/max.

When a host ticks "Use GoBnB AI Pricing", every open night gets its own price:

    price = base price x (1 + sum of the signals below), clamped to the host's min and max

Signals (all from data GoBnB already has, no paid service):
- Weekend: Fri/Sat nights (only when the host set no separate weekend price).
- Festivals and long weekends: Diwali, Holi, Durga Puja/Dussehra, Christmas-New Year,
  Ganesh Chaturthi, Eid, Onam, Republic/Independence Day... (state-specific boosts too).
- Season of the destination: hills, beaches, desert/heritage, Kerala, Ladakh.
- City demand: guest searches for the listing's city in the last 14 days vs other cities.
- Date demand: guests who searched for these exact dates in this city.
- Nearby occupancy: share of other stays in the same city already booked that night.
- Lead time: unbooked nights in the next 2 days get a small last-minute discount.

A price the host set for a date in the calendar always wins over AI Pricing.
Every price comes with short reasons ("Diwali +25%"), shown to the host.
"""
import re
import time
from datetime import date, datetime, timedelta, timezone
from typing import Dict, List, Optional, Tuple

from server import db

MAX_UP = 50      # never more than +50% over the base price
MAX_DOWN = 25    # never less than -25% under the base price
DEFAULT_MIN_FACTOR = 0.8
DEFAULT_MAX_FACTOR = 1.5
CACHE_SECONDS = 600


# --------------------------------------------------------------------------- festivals

def _D(s: str) -> date:
    return date.fromisoformat(s)


# (first night, last night, name, percent, only these states or None for all India,
#  extra percent for `boost_states`, boost_states)
def _festival_rows():
    rows = []

    def add(start, end, name, pct, states=None, boost=0, boost_states=None):
        rows.append((_D(start), _D(end), name, pct, states, boost, boost_states or set()))

    for y in (2026, 2027, 2028, 2029):
        add(f"{y}-12-23", f"{y}-12-29", "Christmas holidays", 25)
        add(f"{y}-12-30", f"{y + 1}-01-01", "New Year's Eve", 40, boost=10, boost_states={"Goa"})
        add(f"{y}-01-24", f"{y}-01-26", "Republic Day long weekend", 10)
        add(f"{y}-08-14", f"{y}-08-15", "Independence Day", 10)
        add(f"{y}-10-01", f"{y}-10-02", "Gandhi Jayanti", 8)

    # Lunar festivals (dates from public holiday calendars; Eid dates are approximate)
    lunar = {
        2027: dict(holi="2027-03-22", eid="2027-03-10", bakrid="2027-05-17", good_friday="2027-03-26",
                   ganesh="2027-09-04", onam="2027-09-12", puja_start="2027-10-06", dussehra="2027-10-09",
                   diwali="2027-10-29", guru_nanak="2027-11-14", pongal="2027-01-15"),
        2028: dict(holi="2028-03-11", eid="2028-02-27", bakrid="2028-05-05", good_friday="2028-04-14",
                   ganesh="2028-08-23", onam="2028-09-01", puja_start="2028-09-24", dussehra="2028-09-27",
                   diwali="2028-10-17", guru_nanak="2028-11-01", pongal="2028-01-14"),
    }
    day = timedelta(days=1)
    for v in lunar.values():
        holi, diwali = _D(v["holi"]), _D(v["diwali"])
        add((holi - day).isoformat(), (holi + day).isoformat(), "Holi", 15, boost=10,
            boost_states={"Uttar Pradesh", "Rajasthan", "Delhi"})
        add((diwali - 2 * day).isoformat(), (diwali + 2 * day).isoformat(), "Diwali", 25)
        add(v["puja_start"], v["dussehra"], "Durga Puja & Dussehra", 15, boost=15, boost_states={"West Bengal"})
        gf = _D(v["good_friday"])
        add((gf - day).isoformat(), (gf + day).isoformat(), "Good Friday long weekend", 10, boost=10,
            boost_states={"Goa", "Kerala"})
        g = _D(v["ganesh"])
        add((g - day).isoformat(), (g + 2 * day).isoformat(), "Ganesh Chaturthi", 5, boost=15,
            boost_states={"Maharashtra", "Goa"})
        o = _D(v["onam"])
        add((o - 2 * day).isoformat(), (o + day).isoformat(), "Onam", 0, boost=20, boost_states={"Kerala"})
        for key, name in (("eid", "Eid"), ("bakrid", "Bakrid")):
            e = _D(v[key])
            add((e - day).isoformat(), e.isoformat(), name, 8, boost=10, boost_states={"Jammu and Kashmir"})
        gn = _D(v["guru_nanak"])
        add((gn - day).isoformat(), gn.isoformat(), "Guru Nanak Jayanti", 5, boost=10, boost_states={"Punjab"})
        p = _D(v["pongal"])
        add((p - day).isoformat(), (p + day).isoformat(), "Pongal / Sankranti", 0, boost=15,
            boost_states={"Tamil Nadu", "Andhra Pradesh", "Telangana", "Karnataka"})
    return rows


FESTIVALS = _festival_rows()


def festival_for(d: date, state: str) -> Optional[Tuple[str, int]]:
    best = None
    for start, end, name, pct, _states, boost, boost_states in FESTIVALS:
        if start <= d <= end:
            total = pct + (boost if state in boost_states else 0)
            if total > 0 and (not best or total > best[1]):
                best = (name, total)
    return best


def upcoming_events(state: str, start: date, days: int = 120) -> List[dict]:
    end = start + timedelta(days=days)
    out, seen = [], set()
    for s, e, name, pct, _st, boost, boost_states in sorted(FESTIVALS, key=lambda r: r[0]):
        total = pct + (boost if state in boost_states else 0)
        if total <= 0 or e < start or s > end or (name, s) in seen:
            continue
        seen.add((name, s))
        out.append({"name": name, "from": s.isoformat(), "to": e.isoformat(), "percent": total})
    return out


# --------------------------------------------------------------------------- seasons

HILL_STATES = {"Himachal Pradesh", "Uttarakhand", "Jammu and Kashmir", "Sikkim", "Meghalaya", "Arunachal Pradesh"}
HILL_TOWNS = {"Ooty", "Kodaikanal", "Munnar", "Coorg", "Darjeeling", "Mount Abu", "Lonavala", "Mahabaleshwar",
              "Wayanad", "Chikmagalur", "Yercaud", "Matheran", "Panchgani", "Gangtok", "Shillong", "Tawang"}
BEACH_PLACES = {"Goa", "Gokarna", "Varkala", "Kovalam", "Pondicherry", "Puducherry", "Andaman", "Havelock",
                "Alibaug", "Puri", "Diu", "Daman", "Mandarmani", "Digha", "Tarkarli", "Lakshadweep"}
COLD_DESERT = {"Leh", "Spiti", "Ladakh"}


def season_for(d: date, city: str, state: str) -> Optional[Tuple[str, int]]:
    md = (d.month, d.day)
    if city in COLD_DESERT or state == "Ladakh":
        if 5 <= d.month <= 9:
            return ("Peak season in Ladakh/Spiti", 15)
        if d.month in (12, 1, 2):
            return ("Winter low season", -15)
        return None
    if city in BEACH_PLACES or state in ("Goa", "Andaman and Nicobar Islands", "Lakshadweep"):
        if d.month in (11, 12, 1, 2):
            return ("Beach peak season", 15)
        if 6 <= d.month <= 9:
            return ("Monsoon low season", -15)
        return None
    if city in HILL_TOWNS or state in HILL_STATES:
        if (4, 15) <= md <= (6, 30):
            return ("Summer holiday season in the hills", 15)
        if md >= (12, 20) or md <= (1, 10):
            return ("Snow season", 10)
        if d.month in (7, 8):
            return ("Monsoon low season", -10)
        return None
    if state == "Rajasthan" or city in ("Agra",):
        if d.month in (10, 11, 12, 1, 2, 3):
            return ("Peak tourist season", 10)
        if d.month in (5, 6):
            return ("Summer low season", -10)
        return None
    if state == "Kerala":
        if d.month in (10, 11, 12, 1, 2, 3):
            return ("Peak tourist season", 10)
        if d.month in (6, 7):
            return ("Monsoon low season", -10)
    return None


# --------------------------------------------------------------------------- place + market data

def place_of(location: str) -> Tuple[str, str, List[str]]:
    """(city, state, names to match) for a listing address."""
    from discovery import _parts, _place_for
    parts = _parts(location or "")
    place = _place_for(parts)
    if place:
        return place["name"], place["state"], [place["name"]] + list(place.get("aliases") or [])
    city = parts[-2] if len(parts) >= 3 else (parts[0] if parts else "")
    state = parts[-1] if len(parts) >= 2 else ""
    return city, state, [city] if city else []


_market_cache: Dict[str, Tuple[float, dict]] = {}


def _d(value) -> Optional[date]:
    if value is None:
        return None
    if isinstance(value, datetime):
        if value.tzinfo is not None:
            value = value.astimezone(timezone.utc)
        return value.date()
    if isinstance(value, date):
        return value
    try:
        return date.fromisoformat(str(value)[:10])
    except ValueError:
        return None


async def _search_counts() -> dict:
    """Searches per city in the last 14 days (shared by all cities)."""
    hit = _market_cache.get("__searches__")
    if hit and hit[0] > time.time():
        return hit[1]
    since = (datetime.now(timezone.utc) - timedelta(days=14)).isoformat()
    rows = await db.analytics_events.find({"type": "search", "ts": {"$gte": since}},
                                          {"props": 1}).to_list(20000)
    data = {"rows": [(r.get("props") or {}) for r in rows]}
    _market_cache["__searches__"] = (time.time() + CACHE_SECONDS, data)
    return data


async def market(city: str, state: str, names: List[str]) -> dict:
    """Demand data for one city: search demand ratio, searched nights, nearby occupancy per night."""
    key = f"{city}|{state}".lower()
    hit = _market_cache.get(key)
    if hit and hit[0] > time.time():
        return hit[1]
    names = [n for n in names if n]
    rx = re.compile("|".join(re.escape(n) for n in names), re.I) if names else None
    today = datetime.now(timezone.utc).date()

    # 1) City search demand vs the average city
    rows = (await _search_counts())["rows"]
    per_city: Dict[str, int] = {}
    mine = 0
    searched_nights: Dict[str, int] = {}
    for props in rows:
        loc = str(props.get("location") or "").strip()
        if not loc:
            continue
        per_city[loc.lower()] = per_city.get(loc.lower(), 0) + 1
        if rx and rx.search(loc):
            mine += 1
            ci, co = _d(props.get("check_in")), _d(props.get("check_out"))
            if ci and co and ci >= today and 0 < (co - ci).days <= 30:
                d = ci
                while d < co:
                    searched_nights[d.isoformat()] = searched_nights.get(d.isoformat(), 0) + 1
                    d += timedelta(days=1)
    total = sum(per_city.values())
    avg = total / max(1, len(per_city))
    demand_ratio = (mine / avg) if (total >= 20 and avg > 0) else None

    # 2) Nearby occupancy: other approved stays in the same city booked per night
    occupancy: Dict[str, float] = {}
    n_city = 0
    if rx:
        query = {"is_approved": True, "location": {"$regex": rx.pattern, "$options": "i"}}
        ids = []
        async for p in db.properties.find(query, {"_id": 1, "id": 1}):
            ids += [str(p["_id"])] + ([str(p["id"])] if p.get("id") else [])
            n_city += 1
        if n_city >= 3:
            booked: Dict[str, set] = {}
            async for b in db.bookings.find({"property_id": {"$in": ids}, "status": {"$in": ["pending", "confirmed"]}},
                                            {"property_id": 1, "check_in": 1, "check_out": 1}):
                ci, co = _d(b.get("check_in")), _d(b.get("check_out"))
                if not (ci and co) or co <= today:
                    continue
                d = max(ci, today)
                while d < co and d < today + timedelta(days=400):
                    booked.setdefault(d.isoformat(), set()).add(b.get("property_id"))
                    d += timedelta(days=1)
            occupancy = {k: len(v) / n_city for k, v in booked.items()}

    data = {"demand_ratio": demand_ratio, "city_searches_14d": mine, "searched_nights": searched_nights,
            "occupancy": occupancy, "city_listings": n_city}
    _market_cache[key] = (time.time() + CACHE_SECONDS, data)
    return data


def clear_cache():
    _market_cache.clear()


# --------------------------------------------------------------------------- the engine

def _base_for(prop: dict, d: date) -> float:
    wk = prop.get("weekend_price")
    if wk and d.weekday() in (4, 5):
        return float(wk)
    return float(prop.get("price_per_night") or 0)


def bounds(prop: dict) -> Tuple[float, float]:
    base = float(prop.get("price_per_night") or 0)
    lo = prop.get("ai_min_price") or round(base * DEFAULT_MIN_FACTOR)
    hi = prop.get("ai_max_price") or round(max(base, float(prop.get("weekend_price") or 0)) * DEFAULT_MAX_FACTOR)
    lo, hi = float(lo), float(hi)
    if hi < lo:
        hi = lo
    return lo, hi


def _round(price: float) -> float:
    step = 50 if price >= 3000 else 10
    return float(int(round(price / step)) * step)


def price_night(prop: dict, d: date, mk: dict, city: str, state: str, today: date) -> dict:
    base = _base_for(prop, d)
    reasons: List[Tuple[str, int]] = []
    key = d.isoformat()

    if not prop.get("weekend_price") and d.weekday() in (4, 5):
        reasons.append(("Weekend", 10))
    fest = festival_for(d, state)
    if fest:
        reasons.append(fest)
    season = season_for(d, city, state)
    if season:
        reasons.append(season)
    ratio = mk.get("demand_ratio")
    if ratio is not None:
        where = city or "your area"
        if ratio >= 2:
            reasons.append((f"High search demand for {where}", 10))
        elif ratio >= 1.3:
            reasons.append((f"Good search demand for {where}", 5))
        elif ratio <= 0.4:
            reasons.append((f"Few guests searching {where} right now", -5))
    wanted = mk.get("searched_nights", {}).get(key, 0)
    if wanted >= 8:
        reasons.append(("Many guests searching these dates", 10))
    elif wanted >= 4:
        reasons.append(("Guests searching these dates", 5))
    occ = mk.get("occupancy", {}).get(key, 0.0)
    if occ >= 0.7:
        reasons.append(("Nearby stays almost full", 15))
    elif occ >= 0.45:
        reasons.append(("Nearby stays filling up", 8))
    lead = (d - today).days
    if 0 <= lead <= 2 and not fest and occ < 0.45:
        reasons.append(("Last-minute deal to fill the night", -10))

    pct = sum(p for _, p in reasons)
    pct = max(-MAX_DOWN, min(MAX_UP, pct))
    lo, hi = bounds(prop)
    raw = base * (1 + pct / 100)
    price = _round(raw)
    capped = None
    if price < lo:
        price, capped = float(lo), "min"
    elif price > hi:
        price, capped = float(hi), "max"
    final_pct = round((price / base - 1) * 100) if base else 0
    return {"date": key, "price": price, "base": base, "percent": final_pct,
            "reasons": [{"label": l, "percent": p} for l, p in reasons], "capped": capped,
            "note": explain(final_pct, reasons, capped)}


def explain(pct: int, reasons, capped=None) -> str:
    if not reasons or pct == 0:
        return "Normal price" if not capped else "Kept at your price limit"
    main = sorted(reasons, key=lambda r: -abs(r[1]))
    same = [l for l, p in main if (p > 0) == (pct > 0)][:2]
    word = "raised" if pct > 0 else "lowered"
    text = f"Price {word} {abs(pct)}% for " + " + ".join(same) if same else f"Price {word} {abs(pct)}%"
    if capped == "max":
        text += " (kept within your maximum)"
    elif capped == "min":
        text += " (kept above your minimum)"
    return text


def is_on(prop: dict) -> bool:
    return bool(prop.get("ai_pricing")) and float(prop.get("price_per_night") or 0) > 0


async def ai_prices(prop: dict, start: date, end: date) -> Dict[str, dict]:
    """AI price for every night from start (inclusive) to end (exclusive)."""
    city, state, names = place_of(prop.get("location", ""))
    mk = await market(city, state, names)
    today = datetime.now(timezone.utc).date()
    out = {}
    d = start
    while d < end:
        out[d.isoformat()] = price_night(prop, d, mk, city, state, today)
        d += timedelta(days=1)
    return out


async def display_price(prop: dict, check_in: Optional[date] = None, check_out: Optional[date] = None) -> Optional[float]:
    """Nightly price to show on cards/listing for an AI-priced listing (average over the stay, or tonight)."""
    if not is_on(prop):
        return None
    from host_calendar import nightly_prices
    today = datetime.now(timezone.utc).date()
    ci = check_in if check_in and check_in >= today else today
    nights = (check_out - ci).days if check_out and check_out > ci else 1
    nights = max(1, min(nights, 60))
    prices = await nightly_prices(prop, ci, nights)
    return float(_round(sum(prices) / len(prices))) if prices else None


async def apply_public_price(doc: dict, check_in: Optional[date] = None, check_out: Optional[date] = None) -> dict:
    """For guests: show the AI price as the listing's nightly price (base kept in base_price_per_night)."""
    if not is_on(doc):
        return doc
    price = await display_price(doc, check_in, check_out)
    if price:
        doc["base_price_per_night"] = doc.get("price_per_night")
        doc["price_per_night"] = price
        doc["weekend_price"] = None  # every date's price comes from /availability
        doc["ai_pricing_active"] = True
    return doc


# --------------------------------------------------------------------------- host API

from fastapi import APIRouter, Depends, HTTPException  # noqa: E402
from pydantic import BaseModel, Field  # noqa: E402

from server import User, get_current_user, prop_query  # noqa: E402

router = APIRouter(prefix="/api")


class PreviewIn(BaseModel):
    price_per_night: float = Field(gt=0, le=1000000)
    weekend_price: Optional[float] = None
    location: Optional[str] = ""
    ai_min_price: Optional[float] = None
    ai_max_price: Optional[float] = None
    property_id: Optional[str] = None
    days: int = 60


def _check_bounds(base: float, lo: Optional[float], hi: Optional[float]):
    if lo is not None and lo < 100:
        raise HTTPException(status_code=400, detail="Minimum price must be at least ₹100")
    if lo and hi and hi < lo:
        raise HTTPException(status_code=400, detail="Maximum price must be more than the minimum price")
    if lo and base and lo > base:
        raise HTTPException(status_code=400, detail="Minimum price can't be more than your base price")
    if hi and base and hi < base:
        raise HTTPException(status_code=400, detail="Maximum price can't be less than your base price")


@router.post("/host/ai-pricing/preview")
async def preview(body: PreviewIn, current_user: User = Depends(get_current_user)):
    """What AI Pricing would charge for the next days (works before the listing is saved)."""
    if current_user.role not in ("host", "super_admin"):
        raise HTTPException(status_code=403, detail="Host access required")
    prop = {"price_per_night": body.price_per_night, "weekend_price": body.weekend_price or None,
            "location": body.location or "", "ai_pricing": True,
            "ai_min_price": body.ai_min_price or None, "ai_max_price": body.ai_max_price or None}
    if body.property_id:
        saved = await db.properties.find_one(prop_query(body.property_id))
        if saved and (saved.get("host_id") == str(current_user.id) or current_user.role == "super_admin"):
            prop.update(_id=saved["_id"], id=saved.get("id"), location=body.location or saved.get("location", ""))
    today = datetime.now(timezone.utc).date()
    days = max(7, min(body.days, 120))
    prices = await ai_prices(prop, today, today + timedelta(days=days))
    rows = list(prices.values())
    city, state, names = place_of(prop["location"])
    mk = await market(city, state, names)
    lo, hi = bounds(prop)
    avg = sum(r["price"] for r in rows) / len(rows)
    highlights = sorted([r for r in rows if r["percent"] != 0], key=lambda r: -abs(r["percent"]))[:5]
    highlights.sort(key=lambda r: r["date"])
    return {
        "city": city, "state": state, "min_price": lo, "max_price": hi,
        "average": round(avg), "lowest": min(r["price"] for r in rows), "highest": max(r["price"] for r in rows),
        "average_change_percent": round((avg / body.price_per_night - 1) * 100),
        "city_searches_14d": mk["city_searches_14d"], "nearby_listings": mk["city_listings"],
        "events": upcoming_events(state, today, days),
        "highlights": [{"date": r["date"], "price": r["price"], "percent": r["percent"], "note": r["note"]} for r in highlights],
        "days": [{"date": r["date"], "price": r["price"], "percent": r["percent"], "note": r["note"]} for r in rows],
    }


class ToggleIn(BaseModel):
    enabled: bool
    ai_min_price: Optional[float] = None
    ai_max_price: Optional[float] = None


@router.put("/host/ai-pricing/{property_id}")
async def set_ai_pricing(property_id: str, body: ToggleIn, current_user: User = Depends(get_current_user)):
    if current_user.role not in ("host", "super_admin"):
        raise HTTPException(status_code=403, detail="Host access required")
    prop = await db.properties.find_one(prop_query(property_id))
    if not prop:
        raise HTTPException(status_code=404, detail="Property not found")
    if prop.get("host_id") != str(current_user.id) and current_user.role != "super_admin":
        raise HTTPException(status_code=403, detail="This is not your listing")
    _check_bounds(float(prop.get("price_per_night") or 0), body.ai_min_price, body.ai_max_price)
    upd = {"ai_pricing": body.enabled, "ai_min_price": body.ai_min_price or None, "ai_max_price": body.ai_max_price or None,
           "updated_at": datetime.now(timezone.utc).isoformat()}
    await db.properties.update_one({"_id": prop["_id"]}, {"$set": upd})
    return {"ok": True, **upd}
