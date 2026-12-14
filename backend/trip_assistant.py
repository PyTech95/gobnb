"""
GoBnB AI trip planner ("Plan my trip").

A guest writes what they want in plain words, in English, Hindi or Hinglish:
  "Goa weekend for 4 friends under 6000 with pool"
  "मनाली में फैमिली के लिए 3 दिन, अगले हफ्ते"
and gets matching stays, the search filled in, and a few local tips.

With an Anthropic key (Admin > System Settings > AI) Claude reads the message.
Without a key a built-in parser understands the common cases, so the feature
always works. Follow-up messages refine the last search ("make it cheaper",
"add pool", "3 people").
"""
import re
import time
from collections import defaultdict, deque
from datetime import date, timedelta
from typing import List, Optional

from fastapi import APIRouter, Request
from pydantic import BaseModel, Field

from server import logger

router = APIRouter(prefix="/api")

# --------------------------------------------------------------------- vocab

HINDI_PLACES = {
    "गोवा": "Goa", "मनाली": "Manali", "शिमला": "Shimla", "जयपुर": "Jaipur", "उदयपुर": "Udaipur",
    "दिल्ली": "Delhi", "मुंबई": "Mumbai", "बैंगलोर": "Bengaluru", "बेंगलुरु": "Bengaluru",
    "ऋषिकेश": "Rishikesh", "केरल": "Kerala", "कूर्ग": "Coorg", "मुन्नार": "Munnar", "ऊटी": "Ooty",
    "मसूरी": "Mussoorie", "नैनीताल": "Nainital", "धर्मशाला": "Dharamshala", "कसोल": "Kasol",
    "लोनावला": "Lonavala", "पुणे": "Pune", "आगरा": "Agra", "वाराणसी": "Varanasi", "बनारस": "Varanasi",
    "अमृतसर": "Amritsar", "लद्दाख": "Ladakh", "लेह": "Leh", "जैसलमेर": "Jaisalmer", "जोधपुर": "Jodhpur",
    "हैदराबाद": "Hyderabad", "चेन्नई": "Chennai", "कोलकाता": "Kolkata", "पुडुचेरी": "Puducherry",
    "दार्जिलिंग": "Darjeeling", "गंगटोक": "Gangtok", "अलीबाग": "Alibaug", "माउंट आबू": "Mount Abu",
    "पुष्कर": "Pushkar", "हरिद्वार": "Haridwar", "अंडमान": "Andaman", "कश्मीर": "Srinagar", "श्रीनगर": "Srinagar",
}

FEATURE_WORDS = [
    # (regex, kind, value)
    (r"\bpool|swimming|पूल|स्विमिंग", "keyword", "pool"),
    (r"\bbeach|sea ?view|समुद्र|बीच", "keyword", "beach|sea"),
    (r"\bmountain|hill|snow|पहाड़|बर्फ", "keyword", "mountain|hill|valley|snow"),
    (r"\blake|झील", "keyword", "lake"),
    (r"\bheritage|haveli|palace|fort|हवेली|महल", "keyword", "heritage|haveli|palace|fort"),
    (r"\bvilla\b|विला", "keyword", "villa"),
    (r"\bcamp|tent|glamp", "keyword", "camp|tent|glamp"),
    (r"\bpets?\b|\bdog|\bcat\b|पालतू|कुत्त", "flag", "pets"),
    (r"\bcouple|unmarried|कपल", "flag", "couple_friendly"),
    (r"local id|same city", "flag", "local_id"),
    (r"day ?use|few hours|hourly|कुछ घंटे|दिन में", "flag", "day_use"),
    (r"pay at (the )?(property|hotel)|part pay|pay later|बाद में पे", "flag", "part_payment"),
    (r"free cancel|flexible|refund", "flag", "free_cancellation"),
    (r"instant", "flag", "instant_book"),
    (r"star host|top host|best host", "flag", "star_host"),
]
AMENITY_WORDS = [
    (r"\bwifi|wi-fi|internet|work ?from", "WiFi"), (r"\bparking|car\b|पार्किंग", "Parking"),
    (r"\bkitchen|cook|रसोई|किचन", "Kitchen"), (r"\bbreakfast|नाश्त", "Breakfast"),
]
MONTHS = {m: i + 1 for i, m in enumerate(
    ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"])}
HINDI_NUM = {"एक": 1, "दो": 2, "तीन": 3, "चार": 4, "पांच": 5, "पाँच": 5, "छह": 6, "सात": 7, "आठ": 8, "दस": 10}
FESTIVAL_WORDS = {"diwali": "Diwali", "दिवाली": "Diwali", "holi": "Holi", "होली": "Holi",
                  "dussehra": "Durga Puja & Dussehra", "durga puja": "Durga Puja & Dussehra",
                  "onam": "Onam", "pongal": "Pongal / Sankranti", "eid": "Eid", "good friday": "Good Friday long weekend",
                  "ganesh": "Ganesh Chaturthi"}

FLAG_KEYS = ["couple_friendly", "local_id", "pets", "free_cancellation", "star_host", "day_use",
             "part_payment", "instant_book"]


def _num(s: str) -> Optional[int]:
    s = s.replace(",", "").strip().lower()
    m = re.match(r"(\d+(?:\.\d+)?)\s*(k|हज़ार|हजार|thousand)?", s)
    if not m:
        return None
    v = float(m.group(1))
    if m.group(2):
        v *= 1000
    return int(v)


def _next_weekday(today: date, wd: int, skip_this=False) -> date:
    d = today + timedelta(days=(wd - today.weekday()) % 7)
    # "next weekend" said on Mon-Thu means the one after this; on Fri-Sun the coming one
    if skip_this and today.weekday() in (0, 1, 2, 3) and wd >= 4:
        d += timedelta(days=7)
    return d


def _find_place(text: str):
    from discovery import _best_place
    for hi, name in HINDI_PLACES.items():
        if hi in text:
            return name
    words = re.findall(r"[a-zA-Z]+", text)
    stop = {"for", "the", "with", "and", "in", "to", "a", "me", "stay", "trip", "week", "weekend", "next", "this",
            "under", "budget", "people", "friends", "family", "couple", "pool", "villa", "near", "days", "nights",
            "night", "day", "use", "cheap", "best", "hotel", "home", "room", "guests", "kids", "pet", "pets",
            "chahiye", "mein", "ke", "liye", "ka", "ki", "se", "tak", "log", "din", "raat", "plan", "my", "beach",
            "mountain", "lake", "hill", "view", "free", "cancellation", "pay", "property", "at", "book", "want",
            "need", "show", "find", "party", "honeymoon", "holiday", "vacation", "friendly", "please", "options", "place", "places", "trip", "stays", "hotels", "homestay", "cheaper", "budget", "under", "below", "within", "around", "tomorrow", "today", "kal", "aaj",
            "december", "january", "new", "year", "star", "host", "instant", "wifi", "parking", "kitchen", "hours"}
    best, best_s = None, 0
    for n in (2, 1):
        for i in range(len(words) - n + 1):
            chunk = " ".join(words[i:i + n])
            if n == 1 and (chunk.lower() in stop or len(chunk) < 3):
                continue
            place, s = _best_place(chunk, min_score=88 if len(chunk) < 5 else 78)
            if place and s > best_s:
                best, best_s = place["name"], s
    if not best:  # typo pass ("Shimal" -> Shimla), only on longer unknown words
        for w in words:
            if len(w) >= 5 and w.lower() not in stop and w.lower() not in FESTIVAL_WORDS:
                place, s = _best_place(w, min_score=60)
                if place and s > best_s:
                    best, best_s = place["name"], s
    return best


def parse_message(text: str, today: date) -> dict:
    """Built-in understanding of a trip request (used when AI is off or fails)."""
    t = text.strip()
    low = t.lower()
    out: dict = {}

    place = _find_place(t)
    if place:
        out["location"] = place

    # guests
    m = re.search(r"(\d+|" + "|".join(HINDI_NUM) + r")\s*(people|persons?|guests?|adults?|friends?|pax|log|लोग|लोगों|दोस्त|members?|of us)", low)
    if m:
        g = m.group(1)
        out["guests"] = int(g) if g.isdigit() else HINDI_NUM[g]
    elif re.search(r"\bcouple|honeymoon|wife|husband|partner|कपल|पत्नी", low):
        out["guests"] = 2
    elif re.search(r"\bsolo|alone|अकेले", low):
        out["guests"] = 1
    elif re.search(r"family|फैमिली|परिवार", low):
        out["guests"] = 4
    kids = re.search(r"(\d+)\s*(kids?|children|बच्चे)", low)
    if kids and out.get("guests"):
        out["guests"] += int(kids.group(1))

    # budget
    m = re.search(r"(?:under|below|less than|within|max|budget|upto|up to|₹|rs\.?|inr)\s*₹?\s*(\d[\d,]*(?:\.\d+)?\s*(?:k|thousand)?)", low) \
        or re.search(r"(\d[\d,]*\s*(?:k|हज़ार|हजार)?)\s*(?:तक|tak|se kam|से कम|ke andar|के अंदर)", low)
    if m:
        v = _num(m.group(1))
        if v and v >= 300:
            out["max_price"] = v
    if re.search(r"\bcheap|budget|affordable|sasta|सस्त|kam daam", low):
        out["sort"] = "price_asc"
    elif re.search(r"\bluxury|premium|best rated|top rated|lavish|लग्ज़री|लग्जरी", low):
        out["sort"] = "rating"

    # length of stay
    nights = None
    m = re.search(r"(\d+|" + "|".join(HINDI_NUM) + r")\s*(nights?|days?|din|दिन|रात)", low)
    if m:
        g = m.group(1)
        n = int(g) if g.isdigit() else HINDI_NUM[g]
        nights = max(1, n - 1) if re.match(r"days?|din|दिन", m.group(2)) and n > 1 else n

    # dates
    start = None
    if re.search(r"next weekend|अगले वीकेंड|agle weekend", low):
        start = _next_weekday(today, 4, skip_this=True)
        nights = nights or 2
    elif re.search(r"weekend|वीकेंड", low):
        start = _next_weekday(today, 4)
        nights = nights or 2
    elif re.search(r"day after tomorrow|parso|परसों", low):
        start = today + timedelta(days=2)
    elif re.search(r"tomorrow|\bkal\b|कल", low):
        start = today + timedelta(days=1)
    elif re.search(r"\btoday|tonight|\baaj\b|आज", low):
        start = today
    elif re.search(r"next week|अगले हफ्ते|agle hafte", low):
        start = _next_weekday(today, 0, skip_this=True)
    elif re.search(r"new year|नया साल|न्यू ईयर", low):
        y = today.year if today < date(today.year, 12, 31) else today.year + 1
        start, nights = date(y, 12, 30), nights or 3
    else:
        for w, fname in FESTIVAL_WORDS.items():
            if w in low:
                try:
                    from ai_pricing import FESTIVALS
                    for row in sorted(FESTIVALS, key=lambda r: str(r[0])):
                        s = row[0] if isinstance(row[0], date) else date.fromisoformat(str(row[0])[:10])
                        if row[2] == fname and s >= today:
                            start, nights = s, nights or 2
                            break
                except Exception as e:  # pragma: no cover
                    logger.warning(f"trip planner festival lookup: {e}")
                break
        if not start:
            m = re.search(r"(\d{1,2})\s*(?:st|nd|rd|th)?\s*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*", low) \
                or re.search(r"(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s*(\d{1,2})", low)
            if m:
                a, b = m.groups()
                day_s, mon = (a, b) if a.isdigit() else (b, a)
                try:
                    d = date(today.year, MONTHS[mon], int(day_s))
                    if d < today:
                        d = date(today.year + 1, MONTHS[mon], int(day_s))
                    start = d
                except ValueError:
                    pass
            else:
                m = re.search(r"\b(\d{1,2})[/-](\d{1,2})\b", low)
                if m:
                    try:
                        d = date(today.year, int(m.group(2)), int(m.group(1)))
                        start = d if d >= today else date(today.year + 1, d.month, d.day)
                    except ValueError:
                        pass

    flags = {}
    for rx, kind, val in FEATURE_WORDS:
        if re.search(rx, low):
            if kind == "keyword":
                out["keyword"] = (out["keyword"] + "|" + val) if out.get("keyword") else val
            else:
                flags[val] = True
    if flags.get("day_use"):
        nights = 0
    if start is not None:
        out["check_in"] = start.isoformat()
        out["check_out"] = (start + timedelta(days=max(nights or 1, 1))).isoformat()
        if flags.get("day_use"):
            out["check_out"] = start.isoformat()
    elif nights:
        out["nights"] = nights
    amen = [a for rx, a in AMENITY_WORDS if re.search(rx, low)]
    if amen:
        out["amenities"] = amen
    if flags:
        out["flags"] = flags

    # refinements of the previous search
    if re.search(r"cheaper|less expensive|sasta|kam budget|सस्ता", low):
        out["_cheaper"] = True
    if re.search(r"remove filters|clear|reset|start over|sab hatao", low):
        out["_reset"] = True
    return out


# --------------------------------------------------------------------- AI

AI_SCHEMA = {
    "type": "object",
    "properties": {
        "location": {"type": "string", "description": "Indian city / destination, empty if none"},
        "check_in": {"type": "string", "description": "YYYY-MM-DD or empty"},
        "check_out": {"type": "string", "description": "YYYY-MM-DD or empty"},
        "guests": {"type": "integer"},
        "max_price": {"type": "integer", "description": "max price per night in INR, 0 if none"},
        "keyword": {"type": "string", "description": "pipe separated words like pool|beach, empty if none"},
        "sort": {"type": "string", "enum": ["", "price_asc", "price_desc", "rating"]},
        "flags": {"type": "array", "items": {"type": "string", "enum": FLAG_KEYS}},
        "reply": {"type": "string", "description": "1-2 friendly sentences in the guest's language"},
        "tips": {"type": "array", "items": {"type": "string"}, "description": "up to 3 short local travel tips"},
    },
    "required": ["location", "check_in", "check_out", "guests", "max_price", "keyword", "sort", "flags", "reply", "tips"],
    "additionalProperties": False,
}


async def ai_parse(text: str, history: list, prev: dict, today: date) -> Optional[dict]:
    from ai_helper import ai_enabled, ask_json
    if not await ai_enabled():
        return None
    convo = "\n".join(f"{h.get('role', 'user')}: {str(h.get('text', ''))[:400]}" for h in history[-6:])
    system = (
        "You are GoBnB's trip planner for homestays, villas and hotels in India. "
        f"Today is {today.isoformat()} ({today.strftime('%A')}). Turn the guest's request into search filters. "
        "Keep filters from the previous search unless the guest changes them. Weekend = Friday to Sunday. "
        "A 'day use' request means a few daytime hours: check_out equals check_in. "
        "Reply in the same language and script the guest used (Hindi, Hinglish or English). Never invent listings, "
        "prices or availability; the app shows real results under your reply. Tips must be practical "
        "(best area to stay, how to get there, what to book early). Leave tips empty if no destination."
    )
    content = [{"type": "text", "text": f"Previous search: {prev}\nConversation so far:\n{convo}\n\nGuest: {text}"}]
    res = await ask_json(system, content, AI_SCHEMA, max_tokens=1200, effort="low")
    if not res:
        return None
    out = {k: res.get(k) for k in ("location", "check_in", "check_out", "guests", "max_price", "keyword", "sort") if res.get(k)}
    if res.get("flags"):
        out["flags"] = {f: True for f in res["flags"] if f in FLAG_KEYS}
    out["_reply"] = (res.get("reply") or "").strip()[:500]
    out["_tips"] = [str(x)[:200] for x in (res.get("tips") or [])][:3]
    return out


# --------------------------------------------------------------------- API

class TripMsg(BaseModel):
    message: str = Field(..., min_length=1, max_length=600)
    history: List[dict] = []
    previous: dict = {}


_HITS: dict = defaultdict(deque)


def _allow_ai(ip: str, limit=15, window=600) -> bool:
    q, now = _HITS[ip], time.time()
    while q and now - q[0] > window:
        q.popleft()
    if len(q) >= limit:
        return False
    q.append(now)
    return True


def _is_hindi(s: str) -> bool:
    return bool(re.search(r"[ऀ-ॿ]", s))


def _clean_date(s, today: date) -> Optional[str]:
    try:
        d = date.fromisoformat(str(s)[:10])
        return d.isoformat() if today <= d <= today + timedelta(days=540) else None
    except ValueError:
        return None


def merge_params(prev: dict, new: dict, today: date) -> dict:
    p = {} if new.get("_reset") else {k: v for k, v in (prev or {}).items() if not k.startswith("_")}
    if new.get("location") and new["location"] != p.get("location"):
        p.pop("keyword", None)
    for k in ("location", "guests", "max_price", "sort", "keyword", "amenities"):
        if new.get(k):
            p[k] = new[k]
    if new.get("check_in"):
        p["check_in"], p["check_out"] = new["check_in"], new.get("check_out") or new["check_in"]
    elif new.get("nights") and p.get("check_in"):
        p["check_out"] = (date.fromisoformat(p["check_in"]) + timedelta(days=new["nights"])).isoformat()
    if new.get("flags"):
        p["flags"] = {**(p.get("flags") or {}), **new["flags"]}
    if new.get("_cheaper"):
        p["sort"] = "price_asc"
        if p.get("max_price"):
            p["max_price"] = int(p["max_price"] * 0.75)
    for k in ("check_in", "check_out"):
        if p.get(k) and not _clean_date(p[k], today):
            p.pop("check_in", None), p.pop("check_out", None)
    if p.get("guests"):
        p["guests"] = max(1, min(int(p["guests"]), 30))
    return p


async def run_search(p: dict) -> list:
    from features import search_properties
    fl = p.get("flags") or {}
    day_use = bool(fl.get("day_use"))
    rows = await search_properties(
        location=p.get("location"), max_price=p.get("max_price") or None, guests=p.get("guests"),
        amenities=",".join(p.get("amenities") or []) or None,
        check_in=None if day_use else p.get("check_in"), check_out=None if day_use else p.get("check_out"),
        sort=p.get("sort") or None, keyword=p.get("keyword"),
        instant_book=fl.get("instant_book") or None, couple_friendly=fl.get("couple_friendly") or None,
        local_id=fl.get("local_id") or None, pets=fl.get("pets") or None,
        free_cancellation=fl.get("free_cancellation") or None, star_host=fl.get("star_host") or None,
        day_use=day_use or None, part_payment=fl.get("part_payment") or None,
        skip=0, limit=12, response=None,
    )
    return rows or []


def _card(r: dict) -> dict:
    return {k: r.get(k) for k in ("id", "title", "location", "price_per_night", "rating_avg", "review_count",
                                  "star_host", "day_use_price", "property_type", "max_guests")} | {
        "image": (r.get("images") or [None])[0]}


def _summary(p: dict, hindi: bool) -> str:
    bits = []
    if p.get("location"):
        bits.append(p["location"])
    if p.get("check_in"):
        ci = date.fromisoformat(p["check_in"])
        co = date.fromisoformat(p.get("check_out") or p["check_in"])
        n = (co - ci).days
        bits.append(ci.strftime("%d %b") + (f" – {co.strftime('%d %b')} ({n} night{'s' if n != 1 else ''})" if n > 0 else " (day use)"))
    if p.get("guests"):
        bits.append(f"{p['guests']} guest{'s' if p['guests'] > 1 else ''}")
    if p.get("max_price"):
        bits.append(f"under ₹{p['max_price']:,}/night")
    return " · ".join(bits)


@router.post("/ai/trip-plan")
async def trip_plan(body: TripMsg, request: Request):
    today = date.today()
    text = body.message.strip()
    hindi = _is_hindi(text)
    ip = (request.headers.get("x-forwarded-for", "").split(",")[0].strip()
          or (request.client.host if request.client else ""))
    parsed, used_ai = None, False
    if _allow_ai(ip):
        try:
            parsed = await ai_parse(text, body.history, body.previous, today)
            used_ai = parsed is not None
        except Exception as e:
            logger.warning(f"trip planner AI failed: {e}")
    if parsed is None:
        parsed = parse_message(text, today)
    params = merge_params(body.previous, parsed, today)
    rows = await run_search(params) if params else []
    relaxed, used = None, params
    if params and not rows:  # nothing fits everything: loosen one thing at a time and say what changed
        for key, label_en, label_hi in (("keyword", "without that feature", "उस सुविधा के बिना"),
                                        ("max_price", "a little over your budget", "बजट से थोड़ा ऊपर"),
                                        ("flags", "without the extra filters", "बाकी फ़िल्टर्स हटाकर"),
                                        ("check_in", "on other dates", "दूसरी तारीख़ों पर")):
            if params.get(key):
                trial = {k: v for k, v in params.items() if k != key and not (key == "check_in" and k == "check_out")}
                rows = await run_search(trial)
                if rows:
                    relaxed, used = (label_hi if hindi else label_en), trial
                    break
    summary = _summary(params, hindi)

    reply = parsed.get("_reply") if used_ai else None
    if not reply:
        if not params:
            reply = ("बताइए कहाँ जाना है, कब और कितने लोग? जैसे: 'गोवा, अगले वीकेंड, 4 दोस्त, 6000 तक'"
                     if hindi else "Tell me where, when and how many of you. For example: 'Goa next weekend for 4 friends under ₹6,000 with a pool'.")
        elif rows and relaxed:
            reply = (f"सब शर्तों वाली जगह नहीं मिली, पर {relaxed} ये {len(rows)} जगहें हैं।" if hindi
                     else f"Nothing matched everything, but here {'is 1 stay' if len(rows) == 1 else f'are {len(rows)} stays'} {relaxed}.")
        elif rows:
            reply = (f"आपके लिए {len(rows)} बढ़िया जगहें मिलीं" if hindi else f"I found {len(rows)} stay{'s' if len(rows) != 1 else ''} for you") + (f": {summary}." if summary else ".")
        else:
            reply = ("इन फ़िल्टर्स के साथ अभी कोई जगह नहीं मिली। बजट बढ़ाएँ या दूसरी तारीख़ आज़माएँ।" if hindi
                     else "Nothing matches all of that right now. Try a higher budget, other dates or a nearby place.")
    if not params.get("location") and params and not used_ai:
        reply += " " + ("कौन सा शहर?" if hindi else "Which city or area would you like?")

    suggestions = []
    if params.get("location") and not params.get("check_in"):
        suggestions.append("इस वीकेंड" if hindi else "This weekend")
    if params.get("location") and not params.get("guests"):
        suggestions.append("2 लोग" if hindi else "2 guests")
    if rows and not params.get("sort") == "price_asc":
        suggestions.append("सस्ता दिखाओ" if hindi else "Cheaper options")
    if params.get("location") and not (params.get("keyword") or "").count("pool"):
        suggestions.append("पूल वाली जगह" if hindi else "With a pool")
    if params.get("location") and not (params.get("flags") or {}).get("couple_friendly"):
        suggestions.append("कपल फ्रेंडली" if hindi else "Couple friendly")

    return {
        "reply": reply,
        "params": params,
        "search": used,  # what the results were found with (may be loosened), used by "See all"
        "summary": summary,
        "results": [_card(r) for r in rows[:6]],
        "total": len(rows),
        "tips": parsed.get("_tips") or [] if used_ai else [],
        "suggestions": suggestions[:4],
        "ai": used_ai,
    }
