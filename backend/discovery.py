"""
Smart search (Airbnb / MakeMyTrip style) and host insights.

- GET /api/search/suggest?q=shi   -> Shimla, ...   ("del" -> Delhi, "aipur" -> Jaipur, "banglore" -> Bengaluru)
  Mixes well-known Indian places, areas taken from live listings (e.g. "Candolim, Goa") and listing names.
  Matching is forgiving: prefix, word prefix, inside the word, letters in order, and 1-2 typos.
- expand_location(): used by /api/search so "Bangalore" also finds "Bengaluru" and a typo like "Shimal"
  still finds Shimla stays.
- GET /api/host/insights -> listing health score with simple to-do tips, and how many guests searched
  each listing's city in the last 30 days.
"""
import re
import time
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException

from server import User, db, get_current_user, oid
from india_places import PLACES, STATES

router = APIRouter(prefix="/api")


# ------------------------------------------------------------------ matching

def norm(s: str) -> str:
    return re.sub(r"[^a-z0-9 ]+", " ", (s or "").lower()).strip()


def _squash(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "", (s or "").lower())


def _dl(a: str, b: str) -> int:
    """Damerau-Levenshtein (optimal string alignment) distance."""
    la, lb = len(a), len(b)
    if abs(la - lb) > 3:
        return 9
    d = [[0] * (lb + 1) for _ in range(la + 1)]
    for i in range(la + 1):
        d[i][0] = i
    for j in range(lb + 1):
        d[0][j] = j
    for i in range(1, la + 1):
        for j in range(1, lb + 1):
            cost = 0 if a[i - 1] == b[j - 1] else 1
            d[i][j] = min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost)
            if i > 1 and j > 1 and a[i - 1] == b[j - 2] and a[i - 2] == b[j - 1]:
                d[i][j] = min(d[i][j], d[i - 2][j - 2] + 1)
    return d[la][lb]


def _subseq(q: str, t: str) -> bool:
    it = iter(t)
    return all(c in it for c in q)


def match_score(q: str, text: str) -> int:
    """0 = no match. Higher is better (100 exact)."""
    qn, tn = norm(q), norm(text)
    if not qn or not tn:
        return 0
    qs, ts = _squash(qn), _squash(tn)
    if qs == ts:
        return 100
    if ts.startswith(qs):
        return 92 - min(len(ts) - len(qs), 10) // 3
    words = tn.split()
    if any(w.startswith(qs) for w in words) or any(w.startswith(qn) for w in words):
        return 84
    if len(qs) >= 4 and qs in ts:
        return 74
    if len(qs) >= 4:
        # typo tolerance on the start of a word ("shiml" ~ "shimla", "banglore" ~ "bangalore")
        allowed = 1 if len(qs) <= 6 else 2
        for w in [ts] + words:
            if not w or w[0] != qs[0]:
                continue
            for cut in (len(qs) - 1, len(qs), len(qs) + 1):
                if cut <= 0 or cut > len(w):
                    continue
                if _dl(qs, w[:cut]) <= allowed:
                    return 64
        if qs[0] == ts[0] and _subseq(qs, ts):
            return 52
    return 0


# ------------------------------------------------------------------ live listing index (cached)

_CACHE = {"at": 0.0, "data": None}
_PIN = re.compile(r"\s*-?\s*\b\d{6}\b\s*$")


def _parts(location: str):
    text = _PIN.sub("", (location or "").strip())
    parts = [p.strip() for p in text.split(",") if p.strip()]
    return [p for p in parts if p.lower() not in ("india", "bharat")]


def _place_for(parts):
    """Best catalogue place named in an address (prefers the most specific/popular)."""
    lower = [p.lower() for p in parts]
    for p in PLACES:
        if p["kind"] == "state":
            continue
        names = [p["name"].lower()] + p["aliases"]
        if any(n in lower for n in names):
            return p
    for p in PLACES:  # state-level fallback
        if p["kind"] == "state" and p["name"].lower() in lower:
            return p
    return None


async def _index():
    if _CACHE["data"] is not None and time.time() - _CACHE["at"] < 60:
        return _CACHE["data"]
    city_counts, areas, props = {}, {}, []
    async for p in db.properties.find({"is_approved": True},
                                      {"title": 1, "location": 1, "images": 1, "price_per_night": 1,
                                       "property_type": 1, "rating_avg": 1}):
        parts = _parts(p.get("location", ""))
        place = _place_for(parts)
        city = place["name"] if place else (parts[-2] if len(parts) >= 3 else (parts[0] if parts else ""))
        state = place["state"] if place else (parts[-1] if len(parts) >= 2 else "")
        if city:
            city_counts[city.lower()] = city_counts.get(city.lower(), 0) + 1
        if state:
            city_counts[state.lower()] = city_counts.get(state.lower(), 0) + 1
        for a in parts:
            al = a.lower()
            if al in (city.lower(), state.lower()) or al in {s.lower() for s in STATES} or len(a) < 3:
                continue
            if any(al == n for pl in PLACES for n in [pl["name"].lower()] + pl["aliases"]):
                continue
            key = (al, city.lower())
            row = areas.setdefault(key, {"name": a, "city": city, "state": state, "count": 0})
            row["count"] += 1
        props.append({"id": str(p["_id"]), "title": p.get("title", ""), "city": city, "state": state,
                      "image": (p.get("images") or [None])[0], "price": p.get("price_per_night"),
                      "type": p.get("property_type"), "rating": p.get("rating_avg")})
    data = {"counts": city_counts, "areas": list(areas.values()), "props": props}
    _CACHE.update(at=time.time(), data=data)
    return data


def _best_place(q: str, min_score: int = 60):
    best, best_s = None, 0
    for p in PLACES:
        s = max([match_score(q, p["name"])] + [match_score(q, a) - 2 for a in p["aliases"]])
        if s > best_s:
            best, best_s = p, s
    return (best, best_s) if best_s >= min_score else (None, 0)


# ------------------------------------------------------------------ suggest

@router.get("/search/suggest")
async def suggest(q: str = "", limit: int = 8):
    q = (q or "").strip()[:60]
    limit = max(1, min(limit, 12))
    idx = await _index()
    counts = idx["counts"]
    out = []
    if not q:
        # Nothing typed yet: places that have stays, most stays first, then popular places.
        rows = sorted((p for p in PLACES if p["kind"] != "state"),
                      key=lambda p: (-counts.get(p["name"].lower(), 0), -p["pop"]))
        for p in rows[:limit]:
            out.append(_place_row(p, counts, 0))
        return out

    scored = []
    for p in PLACES:
        name_s = match_score(q, p["name"])
        alias_s = max([match_score(q, a) - 2 for a in p["aliases"]] or [0])
        s = max(name_s, alias_s)
        if s:
            n = counts.get(p["name"].lower(), 0)
            rank = s + min(n, 10) * 1.5 + p["pop"] * 0.8 - (4 if p["kind"] == "state" else 0)
            row = _place_row(p, counts, rank)
            if alias_s > name_s and alias_s >= 80:
                row["matched"] = next((a for a in p["aliases"] if match_score(q, a) - 2 == alias_s), None)
            scored.append(row)
    for a in idx["areas"]:
        s = match_score(q, a["name"])
        if s >= 60:
            scored.append({"type": "area", "label": a["name"], "sublabel": ", ".join(dict.fromkeys(x for x in (a["city"], a["state"]) if x)),
                           "value": f"{a['name']}, {a['city']}" if a["city"] else a["name"], "count": a["count"],
                           "rank": s - 3 + min(a["count"], 5)})
    for p in idx["props"]:
        s = match_score(q, p["title"])
        if s >= 66:
            scored.append({"type": "property", "label": p["title"], "sublabel": ", ".join(dict.fromkeys(x for x in (p["city"], p["state"]) if x)),
                           "property_id": p["id"], "image": p["image"], "price": p["price"], "value": p["title"],
                           "rank": s - 6})
    scored.sort(key=lambda r: -r["rank"])
    if scored:  # once something matches well, hide weak look-alikes
        top = scored[0]["rank"]
        scored = [r for r in scored if r["rank"] >= top - 40]
    seen = set()
    places = [r for r in scored if r["type"] != "property"]
    homes = [r for r in scored if r["type"] == "property"]
    # Up to `limit` places/areas, then up to 3 listings, so a city never gets hidden by listing names.
    for r in places:
        k = (r["type"], r["label"].lower())
        if k in seen:
            continue
        seen.add(k)
        out.append(r)
        if len(out) >= limit:
            break
    out += homes[:3]
    for r in out:
        r.pop("rank", None)
    return out


def _place_row(p, counts, rank):
    n = counts.get(p["name"].lower(), 0)
    sub = "State in India" if p["kind"] == "state" else (p["state"] + ", India" if p["state"] != p["name"] else "India")
    return {"type": "state" if p["kind"] == "state" else "city", "label": p["name"], "sublabel": sub,
            "value": p["name"], "state": p["state"], "count": n, "rank": rank}


# ------------------------------------------------------------------ used by /api/search

def expand_location(text: str):
    """Words to look for in listing addresses: what was typed + the place's other names."""
    t = (text or "").strip()
    if not t:
        return []
    terms = [t]
    head = t.split(",")[0].strip()
    if head and head != t:
        terms.append(head)
    place, s = _best_place(head, min_score=92)
    if place:
        terms += [place["name"]] + place["aliases"]
    out, seen = [], set()
    for x in terms:
        if x.lower() not in seen:
            seen.add(x.lower())
            out.append(x)
    return out


def fuzzy_location(text: str):
    """For a search with no results: the place the guest probably meant ("Shimal" -> Shimla)."""
    head = (text or "").split(",")[0].strip()
    if len(head) < 3:
        return None
    place, _ = _best_place(head, min_score=60)
    return place


@router.get("/search/nearby")
async def nearby(location: str = ""):
    """Other places in the same state that have stays (shown when a search finds nothing)."""
    place = fuzzy_location(location)
    if not place:
        return {"place": None, "nearby": []}
    idx = await _index()
    counts = idx["counts"]
    rows = [{"name": p["name"], "count": counts.get(p["name"].lower(), 0)} for p in PLACES
            if p["state"] == place["state"] and p["name"] != place["name"] and p["kind"] != "state"
            and counts.get(p["name"].lower(), 0) > 0]
    rows.sort(key=lambda r: -r["count"])
    state_count = counts.get(place["state"].lower(), 0)
    return {"place": place["name"], "state": place["state"], "state_count": state_count, "nearby": rows[:6]}


# ------------------------------------------------------------------ host insights

def _health(p: dict, host: dict, synced: bool):
    photos = len(p.get("images") or [])
    desc = len((p.get("description") or "").strip())
    amen = len(p.get("amenities") or [])
    payout = host.get("payout_details") or {}
    payout_ok = bool(payout.get("account_holder") and ((payout.get("account_number_enc") and payout.get("ifsc")) or payout.get("upi_id")))
    checks = [
        ("photos", photos >= 5, 20, f"Add {max(0, 5 - photos)} more photo{'s' if 5 - photos != 1 else ''} (listings with 5+ photos get more bookings)", "editor"),
        ("description", desc >= 150, 10, "Write a longer description (at least 150 letters: rooms, view, nearby places)", "editor"),
        ("amenities", amen >= 6, 10, "Tick at least 6 amenities (Wi-Fi, AC, parking, kitchen...)", "editor"),
        ("instant_book", bool(p.get("instant_book")), 15, "Turn on Instant Book: guests book without waiting, so you rank higher", "editor"),
        ("weekend_price", bool(p.get("weekend_price")), 5, "Set a weekend price to earn more on Fri and Sat nights", "calendar"),
        ("calendar_sync", synced, 15, "Sync your Airbnb / MakeMyTrip calendar so you never get a double booking", "ota-sync"),
        ("verified", bool(host.get("host_verified")), 15, "Upload your ID proof to get the Verified host badge", "verification"),
        ("payout", payout_ok, 10, "Add your bank account or UPI so we can pay you", "earnings"),
    ]
    score = sum(w for _, ok, w, _, _ in checks if ok)
    tips = [{"key": k, "text": t, "go": go, "points": w} for k, ok, w, t, go in checks if not ok]
    return score, tips


@router.get("/host/insights")
async def host_insights(current_user: User = Depends(get_current_user)):
    if current_user.role not in ("host", "super_admin", "admin"):
        raise HTTPException(status_code=403, detail="Hosts only")
    host = await db.users.find_one({"_id": oid(current_user.id)}) or {}
    hid = str(current_user.id)
    props = await db.properties.find({"host_id": hid}).to_list(200)
    since = (datetime.now(timezone.utc) - timedelta(days=30)).isoformat()
    listings, cities = [], {}
    for p in props:
        pid = str(p["_id"])
        synced = bool(await db.ota_connections.find_one({"property_id": pid, "ical_url": {"$nin": [None, ""]}}))
        score, tips = _health(p, host, synced)
        place = _place_for(_parts(p.get("location", "")))
        city = place["name"] if place else (_parts(p.get("location", ""))[:1] or [""])[0]
        cities[city] = cities.get(city) or 0
        views = len(await db.analytics_events.distinct("vid", {"type": "page_view", "ts": {"$gte": since},
                                                               "path": f"/properties/{pid}"}))
        listings.append({"id": pid, "title": p.get("title"), "image": (p.get("images") or [None])[0],
                         "status": "live" if p.get("is_approved") else ("rejected" if p.get("rejection_reason") else "in_review"),
                         "score": score, "tips": tips, "city": city, "views_30d": views})
    demand = []
    for city in cities:
        if not city:
            continue
        names = [city] + next((pl["aliases"] for pl in PLACES if pl["name"] == city), [])
        rx = "|".join(re.escape(n) for n in names)
        n = await db.analytics_events.count_documents({"type": "search", "ts": {"$gte": since},
                                                       "props.location": {"$regex": rx, "$options": "i"}})
        demand.append({"city": city, "searches_30d": n})
    listings.sort(key=lambda r: r["score"])
    avg = round(sum(r["score"] for r in listings) / len(listings)) if listings else 0
    return {"average_score": avg, "listings": listings, "demand": demand}
