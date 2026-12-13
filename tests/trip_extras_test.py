"""Trip reminders (day before check-in, check-out morning) and similar stays.
    python tests/trip_extras_test.py http://127.0.0.1:8001     (needs the local test server's /__test routes)
"""
import random
import sys
import uuid
from datetime import date, datetime, timedelta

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


def mongo(**b):
    return requests.post(ROOT + "/__test/mongo", json=b, timeout=10).json()


props = call("GET", "/search").json()
target = props[3]
sim = call("GET", f"/properties/{target['id']}/similar").json()
check("similar stays returned", isinstance(sim, list) and len(sim) >= 1, sim)
check("similar excludes the listing itself", all(s["id"] != target["id"] for s in sim))
check("similar have card fields", all("price_per_night" in s and "images" in s for s in sim))
check("unknown listing -> empty list", call("GET", "/properties/000000000000000000000000/similar").json() == [])

em = f"tx{uuid.uuid4().hex[:6]}@t.in"
g = call("POST", "/auth/register", json={"email": em, "name": "Ishaan Mehta", "password": "Passw0rd!x", "role": "guest"}).json()
gt, gid = g["access_token"], g["user"]["id"]
# far-future dates so they never clash with other tests, then move them to "tomorrow" in the DB
y = 2040 + random.randint(0, 5)
bk = call("POST", "/bookings", gt, json={"property_id": target["id"], "check_in": f"{y}-03-10T00:00:00", "check_out": f"{y}-03-12T00:00:00", "guests": 2}).json()
check("booking created", bk.get("id") or bk.get("_id"), bk)
fake_now = datetime(2027, 1, 10, 6, 0)  # 11:30 IST
tomorrow = date(2027, 1, 11)
mongo(coll="bookings", op="update", q={"guest_id": gid}, set={"status": "confirmed", "payment_status": "paid",
      "check_in": f"{tomorrow}T00:00:00", "check_out": f"{tomorrow + timedelta(days=2)}T00:00:00",
      "payment_plan": "part", "balance_due": 4500})

ad = f"ta{uuid.uuid4().hex[:6]}@t.in"
call("POST", "/auth/register", json={"email": ad, "name": "Admin", "password": "Passw0rd!x", "role": "guest"})
mongo(coll="users", op="update", q={"email": ad}, set={"role": "super_admin"})
at = call("POST", "/auth/login", json={"email": ad, "password": "Passw0rd!x"}).json()["access_token"]
check("reminder job is admin-only", call("POST", "/admin/jobs/trip-reminders", gt).status_code == 403)
night = call("POST", f"/admin/jobs/trip-reminders?at={datetime(2027, 1, 10, 18, 0).isoformat()}", at).json()  # 23:30 IST
check("no reminders at night", night.get("checkin") == 0, night)
r = call("POST", f"/admin/jobs/trip-reminders?at={fake_now.isoformat()}", at).json()
check("check-in reminder sent", r.get("checkin", 0) >= 1, r)
notes = call("GET", "/notifications", gt).json()["items"]
n = next((x for x in notes if x["type"] == "checkin_reminder"), None)
check("guest got 'trip is tomorrow'", n and "tomorrow" in n["title"], notes[:2])
check("reminder mentions balance to pay", n and "4,500" in n["body"], n)
r2 = call("POST", f"/admin/jobs/trip-reminders?at={fake_now.isoformat()}", at).json()
notes2 = call("GET", "/notifications", gt).json()["items"]
check("sent only once", len([x for x in notes2 if x["type"] == "checkin_reminder"]) == 1, r2)
co = call("POST", f"/admin/jobs/trip-reminders?at={datetime(2027, 1, 13, 3, 0).isoformat()}", at).json()  # 08:30 IST on check-out day
notes3 = call("GET", "/notifications", gt).json()["items"]
check("check-out morning reminder", any(x["title"] == "Check-out today" for x in notes3), co)

print("\nALL PASSED" if not fails else f"\nFAILED {fails}")
sys.exit(1 if fails else 0)
