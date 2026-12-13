"""Photo reviews, change booking dates (unpaid = instant, paid = host approves, cheaper = refund),
shared wishlists. Needs the local runner's /__test/mongo helper.
    python tests/part3_test.py http://127.0.0.1:8001
"""
import io
import sys
import uuid

import requests
from PIL import Image

ROOT = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8001"
B = ROOT + "/api"
fails = []


def check(name, cond, extra=""):
    print(("OK  " if cond else "BAD ") + name + ("" if cond else f"  {extra}"))
    if not cond:
        fails.append(name)


def call(m, path, tok=None, **kw):
    return requests.request(m, B + path, headers={"Authorization": f"Bearer {tok}"} if tok else {}, timeout=30, **kw)


def mongo(**body):
    return requests.post(ROOT + "/__test/mongo", json=body).json()


email = f"p3{uuid.uuid4().hex[:6]}@t.in"
gtok = call("POST", "/auth/register", json={"email": email, "name": "Meera Nair", "password": "Passw0rd!x", "role": "guest"}).json()["access_token"]
requests.post(ROOT + "/__test/pw", json={"email": "demo-host@gobnb.co.in", "pw": "HostPass123!"})
htok = call("POST", "/auth/login", json={"email": "demo-host@gobnb.co.in", "password": "HostPass123!"}).json()["access_token"]
props = call("GET", "/search").json()
prop = props[5]
pid = prop["id"]
import random
y = 2032 + random.randint(0, 5)
m = random.randint(1, 9)


def book(d1, d2):
    r = call("POST", "/bookings", gtok, json={"property_id": pid, "check_in": f"{y}-{m:02d}-{d1:02d}T00:00:00", "check_out": f"{y}-{m:02d}-{d2:02d}T00:00:00", "guests": 2})
    assert r.status_code < 400, r.text
    return r.json()


# --- change dates: unpaid -> instant
b1 = book(3, 5)
bid1 = str(b1.get("id") or b1.get("_id"))
q = call("GET", f"/bookings/{bid1}/change-dates/quote", gtok, params={"check_in": f"{y}-{m:02d}-10T00:00:00", "check_out": f"{y}-{m:02d}-13T00:00:00"}).json()
check("quote for 3 nights", q.get("nights") == 3 and q.get("allowed") is True and q.get("needs_host") is False, q)
r = call("POST", f"/bookings/{bid1}/change-dates", gtok, json={"check_in": f"{y}-{m:02d}-10T00:00:00", "check_out": f"{y}-{m:02d}-13T00:00:00"}).json()
check("unpaid booking changed at once", r.get("applied") is True, r)
trips = call("GET", "/bookings/my-trips", gtok).json()
t1 = next(t for t in trips if t["id"] == bid1)
check("booking now 3 nights with new price", t1["nights"] == 3 and abs(t1["total_price"] - q["new_total"]) < 1 and str(t1["check_in"]).startswith(f"{y}-{m:02d}-10"), t1)

# conflict with another booking
b2 = book(20, 22)
bid2 = str(b2.get("id") or b2.get("_id"))
r = call("POST", f"/bookings/{bid1}/change-dates", gtok, json={"check_in": f"{y}-{m:02d}-19T00:00:00", "check_out": f"{y}-{m:02d}-21T00:00:00"})
check("overlap with another booking refused", r.status_code == 409, r.text)
r = call("POST", f"/bookings/{bid1}/change-dates", gtok, json={"check_in": f"{y}-{m:02d}-11T00:00:00", "check_out": f"{y}-{m:02d}-14T00:00:00"})
check("moving within its own dates is fine", r.status_code == 200, r.text)

# --- paid: host approval, cheaper -> refund
gid = mongo(coll="users", q={"email": email})[0]["_id"]
# make b2 paid + confirmed
before = [t for t in call("GET", "/bookings/my-trips", gtok).json() if t["id"] == bid2][0]
mongo(coll="bookings", op="update", q={"guest_id": gid, "nights": 2, "property_id": before["property_id"]}, set={"payment_status": "paid", "status": "confirmed", "payment_id": "demo_pay_x"})
dear = call("POST", f"/bookings/{bid2}/change-dates", gtok, json={"check_in": f"{y}-{m:02d}-20T00:00:00", "check_out": f"{y}-{m:02d}-24T00:00:00"})
check("paid: dearer dates refused", dear.status_code == 400 and "more" in dear.text, dear.text)
req = call("POST", f"/bookings/{bid2}/change-dates", gtok, json={"check_in": f"{y}-{m:02d}-21T00:00:00", "check_out": f"{y}-{m:02d}-22T00:00:00"}).json()
check("paid: 1-night request sent to host", req.get("applied") is False and req["request"]["status"] == "pending" and req["request"]["difference"] < 0, req)
r = call("POST", f"/bookings/{bid2}/change-dates/respond", gtok, json={"approve": True})
check("guest can't approve own request", r.status_code == 404)
r = call("POST", f"/bookings/{bid2}/change-dates/respond", htok, json={"approve": True}).json()
check("host approves, refund made", r.get("status") == "approved" and r.get("refund") in ("processed", "failed"), r)
after = [t for t in call("GET", "/bookings/my-trips", gtok).json() if t["id"] == bid2][0]
check("paid booking now 1 night, cheaper", after["nights"] == 1 and after["total_price"] < before["total_price"] and after["date_change"]["status"] == "approved", after)
r = call("POST", f"/bookings/{bid2}/change-dates/respond", htok, json={"approve": True})
check("no second approval", r.status_code == 400)

# --- photo reviews
buf = io.BytesIO(); Image.new("RGB", (60, 40), (30, 140, 200)).save(buf, "JPEG"); buf.seek(0)
url = call("POST", "/uploads", gtok, files={"file": ("p.jpg", buf, "image/jpeg")}).json()["url"]
print("upd", mongo(coll="bookings", op="update", q={"guest_id": gid, "nights": 3}, set={"status": "completed", "check_in": "2026-01-01T00:00:00+00:00", "check_out": "2026-01-04T00:00:00+00:00"}))
rv = call("POST", "/reviews", gtok, json={"booking_id": bid1, "rating": 5, "comment": "Lovely stay with a lake view!", "photos": [url, "https://x.com/a.jpg"]})
check("review with photo saved", rv.status_code == 200 and rv.json()["photos"] == [url], rv.text[:300])
pr = call("GET", f"/properties/{pid}/reviews").json()
check("listing reviews expose guest photos", any(p["url"] == url for p in pr.get("photos", [])), pr.get("photos"))

# --- shared wishlist
call("POST", f"/wishlist/{pid}", gtok)
call("POST", f"/wishlist/{props[1]['id']}", gtok)
sh = call("POST", "/wishlist-share", gtok).json()
check("share token", len(sh["token"]) >= 8 and sh["path"].startswith("/saved/"))
check("same token next time", call("POST", "/wishlist-share", gtok).json()["token"] == sh["token"])
pub = call("GET", f"/wishlists/shared/{sh['token']}").json()
check("public list shows owner first name + 2 stays", pub["owner"] == "Meera" and len(pub["items"]) == 2, pub.get("owner"))
check("unknown token 404", call("GET", "/wishlists/shared/doesnotexist123").status_code == 404)

print("\nFAILED:" if fails else "\nALL PASSED", fails)
sys.exit(1 if fails else 0)
