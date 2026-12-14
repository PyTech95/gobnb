"""Search map pins, stay filters (couple friendly, local ID, pets, free cancellation, Star Host),
wishlist price drops and refer & earn.

Needs a running API with the sample listings and the local runner's /__test/mongo helper.
    python tests/stay_extras_test.py http://127.0.0.1:8001
"""
import sys
import uuid

import requests

ROOT = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8001"
B = ROOT + "/api"
fails = []


def check(name, cond, extra=""):
    print(("OK  " if cond else "BAD ") + name + ("" if cond else f"  {extra}"))
    if not cond:
        fails.append(name)


def call(m, path, tok=None, **kw):
    return requests.request(m, B + path, headers={"Authorization": f"Bearer {tok}"} if tok else {}, timeout=30, **kw)


def register(name="Asha Verma"):
    r = call("POST", "/auth/register", json={"email": f"u{uuid.uuid4().hex[:8]}@t.in", "name": name, "password": "Passw0rd!x", "role": "guest"})
    assert r.status_code < 400, r.text
    return r.json()["access_token"]


allr = call("GET", "/search").json()
check("search returns sample listings", len(allr) >= 6, len(allr))
check("every result has map coordinates", all(isinstance(p.get("map_lat"), float) for p in allr), [p.get("title") for p in allr if "map_lat" not in p])
check("results carry star_host flag", all("star_host" in p for p in allr))
jaipur = [p for p in allr if "Jaipur" in (p.get("location") or "")]
check("Jaipur pins near Jaipur", jaipur and all(abs(p["map_lat"] - 26.91) < 0.1 and abs(p["map_lng"] - 75.79) < 0.1 for p in jaipur), [(p["map_lat"], p["map_lng"]) for p in jaipur])

cf = call("GET", "/search", params={"couple_friendly": "true"}).json()
check("couple friendly filter", cf and all(p.get("couple_friendly") for p in cf), len(cf))
lid = call("GET", "/search", params={"local_id": "true"}).json()
check("local ID filter narrows", 0 < len(lid) < len(allr) and all(p.get("local_id_accepted") for p in lid), len(lid))
pets = call("GET", "/search", params={"pets": "true"}).json()
check("pets filter", all(p.get("pets_allowed") for p in pets) and len(pets) < len(allr), len(pets))
fc = call("GET", "/search", params={"free_cancellation": "true"}).json()
check("free cancellation filter", all(p.get("cancellation_policy") in (None, "flexible") for p in fc) and fc)
both = call("GET", "/search", params={"local_id": "true", "pets": "true"}).json()
check("filters combine", all(p.get("local_id_accepted") and p.get("pets_allowed") for p in both))
star = call("GET", "/search", params={"star_host": "true"}).json()
check("star host filter", all(p["star_host"] for p in star))

# price drop
tok = register()
pid = allr[0]["id"]
call("POST", f"/wishlist/{pid}", tok)
check("no drop right after saving", call("GET", "/wishlist/price-drops", tok).json() == {})
orig = allr[0]["price_per_night"]
requests.post(ROOT + "/__test/mongo", json={"coll": "properties", "op": "update", "q": {"title": allr[0]["title"]}, "set": {"price_per_night": orig * 0.8}})
drops = call("GET", "/wishlist/price-drops", tok).json()
check("price drop reported", pid in drops and drops[pid]["drop_percent"] == 20, drops)
requests.post(ROOT + "/__test/mongo", json={"coll": "properties", "op": "update", "q": {"title": allr[0]["title"]}, "set": {"price_per_night": orig}})

# refer & earn
a = register("Rohan Mehta")
ra = call("GET", "/referrals/me", a).json()
check("referral code made", ra["code"].startswith("ROHAN") and ra["invited"] == 0, ra)
check("code is stable", call("GET", "/referrals/me", a).json()["code"] == ra["code"])
check("own code refused", call("POST", "/referrals/claim", a, json={"code": ra["code"]}).status_code == 400)
b = register("Neha")
before = call("GET", "/rewards/me", b).json()["coins"]["balance"]
check("bad code 404", call("POST", "/referrals/claim", b, json={"code": "NOPE9999"}).status_code == 404)
r = call("POST", "/referrals/claim", b, json={"code": ra["code"].lower()})
check("friend claims code", r.status_code == 200 and r.json()["coins"] == 200, r.text)
after = call("GET", "/rewards/me", b).json()["coins"]
check("friend gets 200 GoCoins", after["balance"] == before + 200 and after["referral"] == 200, (before, after))
check("second claim refused", call("POST", "/referrals/claim", b, json={"code": ra["code"]}).status_code == 400)
ra2 = call("GET", "/referrals/me", a).json()
check("inviter sees invited 1, no coins until booking", ra2["invited"] == 1 and ra2["earned"] == 0, ra2)
notes = call("GET", "/notifications", a).json()
items = notes if isinstance(notes, list) else notes.get("items", notes.get("notifications", []))
check("inviter notified", any("joined with your code" in (n.get("title") or "") for n in items), items[:2])

print("\nFAILED:" if fails else "\nALL PASSED", fails)
sys.exit(1 if fails else 0)
