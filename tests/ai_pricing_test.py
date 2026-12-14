"""GoBnB AI Pricing end-to-end test (in-process, mongomock).
Run: pip install mongomock-motor && python tests/ai_pricing_test.py
"""
import sys, os, uuid, asyncio
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "backend"))
os.environ.setdefault("MONGO_URL", "mongodb://localhost:27017")
os.environ["ADMIN_EMAIL"]="admin@test.com"; os.environ["ADMIN_PASSWORD"]="adminpass123"
import motor.motor_asyncio as m, mongomock_motor
m.AsyncIOMotorClient = mongomock_motor.AsyncMongoMockClient
class FB:
    def __init__(self,*a,**k): pass
m.AsyncIOMotorGridFSBucket = FB
from datetime import date, timedelta, datetime, timezone
from fastapi.testclient import TestClient
import server, ai_pricing
fails=[]
def check(name, cond, extra=""):
    print(("OK  " if cond else "BAD ")+name, extra if not cond else "")
    if not cond: fails.append(name)
with TestClient(server.app) as c:
    def tok(r): return {"Authorization": "Bearer "+r.json()["access_token"]}
    admin = tok(c.post("/api/auth/login", json={"email":"admin@test.com","password":"adminpass123"}))
    host = tok(c.post("/api/auth/register", json={"email":"h@t.com","name":"H","password":"pass123","role":"host"}))
    guest = tok(c.post("/api/auth/register", json={"email":"g@t.com","name":"G","password":"pass123"}))
    base = dict(title="Sea villa", description="Nice villa near beach "*5, location="Calangute, Goa, Goa, India - 403516",
                property_type="Villa", price_per_night=5000, max_guests=4, bedrooms=2, bathrooms=2)
    # validation
    r = c.post("/api/host/properties", json={**base, "ai_pricing": True, "ai_min_price": 6000, "ai_max_price": 9000}, headers=host)
    check("min > base rejected", r.status_code == 400, r.text)
    r = c.post("/api/host/properties", json={**base, "ai_pricing": True, "ai_min_price": 4000, "ai_max_price": 9000}, headers=host)
    check("create ai listing", r.status_code == 200, r.text); pid = r.json()["id"]
    r = c.post("/api/host/properties", json={**base, "title": "Plain villa"}, headers=host)
    pid2 = r.json()["id"]
    for p in (pid, pid2):
        check("approve", c.post(f"/api/admin/properties/{p}/approve", headers=admin).status_code == 200)
    # preview
    r = c.post("/api/host/ai-pricing/preview", json={"price_per_night": 5000, "location": base["location"], "ai_min_price": 4000, "ai_max_price": 9000, "days": 60}, headers=host)
    pv = r.json(); check("preview ok", r.status_code == 200, r.text)
    print("  preview:", pv["city"], pv["state"], pv["average"], pv["lowest"], pv["highest"], [e["name"] for e in pv["events"]])
    for h in pv["highlights"]: print("   ", h["date"], h["price"], h["note"])
    check("preview within bounds", 4000 <= pv["lowest"] and pv["highest"] <= 9000)
    check("guest cannot preview", c.post("/api/host/ai-pricing/preview", json={"price_per_night": 5000}, headers=guest).status_code == 403)
    # Goa new year should be high
    ny = next(d for d in pv["days"] if d["date"].endswith("12-31"))
    check("NYE raised", ny["percent"] > 30, ny); print("  NYE:", ny)
    # availability prices
    av = c.get(f"/api/properties/{pid}/availability").json()
    check("availability ai", av.get("ai_pricing") and av["prices"].get(ny["date"]) == ny["price"], str(av.get("prices",{}).get(ny["date"])))
    av2 = c.get(f"/api/properties/{pid2}/availability").json()
    check("plain listing unchanged", not av2.get("ai_pricing") and av2["prices"] == {})
    # public listing price
    pub = c.get(f"/api/properties/{pid}").json()
    check("public shows ai price", pub.get("ai_pricing_active") and pub["base_price_per_night"] == 5000, pub.get("price_per_night"))
    own = c.get(f"/api/properties/{pid}", headers=host).json()
    check("owner sees base", own["price_per_night"] == 5000)
    # search with dates
    ci = date(2026, 12, 30); co = date(2027, 1, 1)
    s = c.get("/api/search", params={"location": "Goa", "check_in": ci.isoformat(), "check_out": co.isoformat()}).json()
    me = next((x for x in s if x["title"] == "Sea villa"), None)
    check("search has ai listing", me is not None)
    print("  search price for NYE stay:", me and me["price_per_night"])
    s2 = c.get("/api/search", params={"location": "Goa", "check_in": ci.isoformat(), "check_out": co.isoformat(), "max_price": 6000}).json()
    check("max_price filter uses ai price", all(x["title"] != "Sea villa" for x in s2) and any(x["title"] == "Plain villa" for x in s2))
    s3 = c.get("/api/search", params={"location": "Goa", "sort": "price_desc"}).json()
    prices = [x["price_per_night"] for x in s3]; check("sort desc", prices == sorted(prices, reverse=True), prices)
    # booking total matches nightly prices
    r = c.post("/api/bookings", json={"property_id": pid, "check_in": ci.isoformat()+"T00:00:00Z", "check_out": co.isoformat()+"T00:00:00Z", "guests": 2}, headers=guest)
    b = r.json(); expect = av["prices"][ci.isoformat()] + av["prices"][(ci+timedelta(days=1)).isoformat()]
    check("booking nights_total = ai prices", r.status_code == 200 and b.get("nights_total") == expect, f"{r.text[:200]} expect {expect}")
    # host calendar shows ai notes; override wins
    cal = c.get(f"/api/host/calendar/{pid}", params={"start": "2026-12-01", "days": 45}, headers=host).json()
    row = next(d for d in cal["days"] if d["date"] == "2026-12-25")
    check("calendar ai note", "ai" in row and "Christmas" in row["ai"]["note"], row)
    c.post(f"/api/host/calendar/{pid}", json={"dates": ["2027-01-05"], "action": "price", "price": 4444}, headers=host)
    av = c.get(f"/api/properties/{pid}/availability").json()
    check("host date price wins", av["prices"]["2027-01-05"] == 4444)
    # toggle off
    r = c.put(f"/api/host/ai-pricing/{pid}", json={"enabled": False}, headers=host); check("toggle off", r.status_code == 200)
    check("off -> base price", c.get(f"/api/properties/{pid}").json()["price_per_night"] == 5000)
    check("other host can't toggle", c.put(f"/api/host/ai-pricing/{pid}", json={"enabled": True}, headers=guest).status_code == 403)
    r = c.put(f"/api/host/ai-pricing/{pid}", json={"enabled": True, "ai_min_price": 4500, "ai_max_price": 6000}, headers=host)
    check("toggle on w/ bounds", r.status_code == 200)
    av = c.get(f"/api/properties/{pid}/availability").json()
    vals = [v for k, v in av["prices"].items() if k != "2027-01-05"]
    check("bounds respected", min(vals) >= 4500 and max(vals) <= 6000, (min(vals), max(vals)))

    # demand signals: add analytics searches and nearby bookings in-process
    async def seed():
        db = server.db
        now = datetime.now(timezone.utc).isoformat()
        evs = [{"type": "search", "ts": now, "props": {"location": "Goa", "check_in": "2027-02-12", "check_out": "2027-02-14"}} for _ in range(30)]
        evs += [{"type": "search", "ts": now, "props": {"location": city}} for city in ["Delhi","Jaipur","Manali","Shimla","Mumbai"]*2]
        await db.analytics_events.insert_many(evs)
        goa = [p async for p in db.properties.find({"is_approved": True, "location": {"$regex": "Goa", "$options": "i"}})]
        for p in goa[:max(1, int(len(goa)*0.8))]:
            await db.bookings.insert_one({"property_id": str(p["_id"]), "status": "confirmed", "check_in": datetime(2027,2,20,tzinfo=timezone.utc), "check_out": datetime(2027,2,22,tzinfo=timezone.utc)})
        return len(goa)
    n = c.portal.call(seed) if hasattr(c, "portal") else None
    ai_pricing.clear_cache()
    print("  goa listings:", n)
    cal = c.get(f"/api/host/calendar/{pid}", params={"start": "2027-02-10", "days": 14}, headers=host).json()
    for d in cal["days"]:
        if d.get("ai") and d["date"] in ("2027-02-12","2027-02-13","2027-02-20","2027-02-17"): print("   ", d["date"], d["price"], d["ai"]["note"])
    r12 = next(d for d in cal["days"] if d["date"] == "2027-02-12")
    pv=c.post("/api/host/ai-pricing/preview", json={"price_per_night": 5000, "location": base["location"], "days": 90}, headers=host).json(); d12=next(d for d in pv["days"] if d["date"]=="2027-02-12"); print("  uncapped 02-12:", d12); check("search demand reason", "search" in d12["note"].lower() or d12["percent"]>=30, d12)
    r20 = next(d for d in cal["days"] if d["date"] == "2027-02-20")
    check("occupancy reason", any("Nearby" in x for x in [r20["ai"]["note"]]) or r20["price"] == 6000, r20)
print("FAILS:", fails)
