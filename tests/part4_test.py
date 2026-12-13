"""Pay part now / rest at the property, and day-use bookings. Uses demo payments.
    python tests/part4_test.py http://127.0.0.1:8001
"""
import random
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


tok = call("POST", "/auth/register", json={"email": f"p4{uuid.uuid4().hex[:6]}@t.in", "name": "Dev Patel", "password": "Passw0rd!x", "role": "guest"}).json()["access_token"]
allp = call("GET", "/search").json()
pp = [p for p in allp if p.get("part_payment")]
nopp = [p for p in allp if not p.get("part_payment")]
du = [p for p in allp if p.get("day_use") and p.get("day_use_price")]
check("search filters exist", len(call("GET", "/search", params={"part_payment": "true"}).json()) == len(pp) and len(call("GET", "/search", params={"day_use": "true"}).json()) == len(du))
y, m = 2040 + random.randint(0, 9), random.randint(1, 9)


def book(p, d1, d2, **extra):
    r = call("POST", "/bookings", tok, json={"property_id": p["id"], "check_in": f"{y}-{m:02d}-{d1:02d}T00:00:00", "check_out": f"{y}-{m:02d}-{d2:02d}T00:00:00", "guests": 1, **extra})
    return r


def trip(bid):
    return next(t for t in call("GET", "/bookings/my-trips", tok).json() if t["id"] == bid)


# --- part payment
b = book(pp[0], 3, 6).json()
bid = str(b.get("id") or b.get("_id"))
total = b["total_price"]
o = call("POST", "/payments/order", tok, json={"booking_id": bid, "plan": "part"}).json()
check("part order = 25% of total", abs(o["amount"] / 100 - __import__("math").ceil(total * 0.25)) < 1, (o.get("amount"), total))
v = call("POST", "/payments/verify", tok, json={"booking_id": bid, "demo": True}).json()
t = trip(bid)
check("paid with balance due at property", t["payment_status"] == "paid" and t["payment_plan"] == "part" and abs(t["amount_paid"] + t["balance_due"] - total) < 1, t)
check("host payout reduced by cash collected", abs(t["host_payout"] - max(0, t["host_payout_full"] - t["balance_due"])) < 1 and t["host_collects_at_property"] == t["balance_due"], t)
c = call("POST", f"/bookings/{bid}/cancel", tok, json={"reason": "plans changed"})
t = trip(bid)
check("cancel refunds at most the advance", c.status_code == 200 and (t.get("refund_amount") or 0) <= t["amount_paid"] + 0.01, (c.text[:200], t.get("refund_amount")))

b2 = book(nopp[0], 3, 5).json()
r = call("POST", "/payments/order", tok, json={"booking_id": str(b2.get('id') or b2.get('_id')), "plan": "part"})
check("part pay refused when host didn't allow it", r.status_code == 400, r.text)
o2 = call("POST", "/payments/order", tok, json={"booking_id": str(b2.get('id') or b2.get('_id'))}).json()
check("full order = total", abs(o2["amount"] / 100 - b2["total_price"]) < 1)

# --- day use
p = du[0]
r = book(p, 12, 12, booking_type="day_use")
check("day-use booking created", r.status_code == 200, r.text[:200])
d = r.json()
check("day-use priced at day rate, 1 date", d["booking_type"] == "day_use" and d["nights_total"] == p["day_use_price"] and d["nights"] == 1, d)
r = book(p, 12, 14)
check("overnight check-in on a day-use date refused", r.status_code == 409, r.status_code)
r = book(p, 10, 12)
check("overnight checking out that morning is fine", r.status_code == 200, r.text[:200])
r = book(p, 12, 12, booking_type="day_use")
check("second day use same date refused", r.status_code == 409)
nodu = next((x for x in allp if not x.get("day_use")), None)
if nodu:
    check("day use refused where not offered", book(nodu, 20, 20, booking_type="day_use").status_code == 400)

print("\nFAILED:" if fails else "\nALL PASSED", fails)
sys.exit(1 if fails else 0)
