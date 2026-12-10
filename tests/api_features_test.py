"""Tests for payments, cancellations, uploads, reviews, wishlist, search,
notifications, password reset, account deletion, admin payment settings.

Backend running + seeded, local MongoDB reachable:
    python tests/api_features_test.py http://localhost:8001/api
"""
import datetime as dt
import hashlib
import io
import sys
import uuid

import requests
from pymongo import MongoClient

B = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8001/api"
mdb = MongoClient("mongodb://localhost:27017")["gobnb_db"]
fails = []


def call(m, path, tok=None, expect=None, **kw):
    h = {"Authorization": f"Bearer {tok}"} if tok else {}
    r = requests.request(m, B + path, headers=h, timeout=30, **kw)
    ok = (r.status_code in expect) if expect else r.status_code < 400
    if not ok:
        fails.append((m, path, r.status_code, r.text[:200]))
    print(f"{'OK ' if ok else 'BAD'} {r.status_code} {m} {path} {'' if ok else r.text[:200]}")
    try:
        return r.json()
    except Exception:
        return None


def login(e, p):
    return call("POST", "/auth/login", json={"email": e, "password": p})["access_token"]


import random
RUN_OFFSET = random.randint(0, 3000)  # each run books its own far-future dates


def day(n):
    if n >= 100:
        n += RUN_OFFSET
    return (dt.datetime.now(dt.timezone.utc) + dt.timedelta(days=n)).replace(hour=12, minute=0, second=0, microsecond=0).isoformat()


admin = login("superadmin@gobnb.com", "superadmin123")
host = login("host@gobnb.com", "host123")
email = f"f{uuid.uuid4().hex[:6]}@t.com"
g = call("POST", "/auth/register", json={"email": email, "name": "Feature Guest", "password": "pass123"})
guest = g["access_token"]

# --- admin payment settings
call("GET", "/admin/settings/payments", guest, expect=[403])
s = call("GET", "/admin/settings/payments", admin)
assert s["mode"] == "demo", s
call("PUT", "/admin/settings/payments", admin, json={"razorpay_key_id": "bad_key"}, expect=[400])
s = call("PUT", "/admin/settings/payments", admin, json={"razorpay_key_id": "rzp_test_ABC123", "razorpay_key_secret": "sekret9999"})
assert s["mode"] == "test" and s["razorpay_key_secret_masked"].endswith("9999") and "sekret" not in str(s), s
raw = mdb.settings.find_one({"_id": "payments"})
assert "sekret" not in raw["razorpay_key_secret"], "secret must be encrypted at rest"
call("POST", "/admin/settings/payments/test", admin)  # network may be blocked; must not 500
s = call("PUT", "/admin/settings/payments", admin, json={"clear_keys": True})
assert s["mode"] == "demo", s
call("PUT", "/admin/settings/payments", admin, json={"guest_service_fee_percent": 10})
cfg = call("GET", "/config")
assert cfg["guest_service_fee_percent"] == 10 and cfg["payments"]["demo"] is True
call("PUT", "/admin/settings/payments", admin, json={"guest_service_fee_percent": 12})

# --- search
props = call("GET", "/search")
call("GET", "/search?location=goa&min_price=1000&max_price=20000&guests=2&sort=price_asc")
r = call("GET", "/search?property_type=Villa")
assert all(p["property_type"].lower().startswith("villa") for p in r)
pid = props[0]["id"]
price = props[0]["price_per_night"]

# --- booking + payment (demo)
b = call("POST", "/bookings", guest, json={"property_id": pid, "check_in": day(200), "check_out": day(202), "guests": 1})
assert b["payment_status"] == "unpaid" and b["subtotal"] == price * 2 and abs(b["total_price"] - price * 2 * 1.12) < 1, b
bid = b["id"]
call("POST", f"/bookings/{bid}/accept", host, expect=[400])  # unpaid
o = call("POST", "/payments/order", guest, json={"booking_id": bid})
assert o["demo"] and o["amount"] == round(b["total_price"] * 100)
call("POST", "/payments/order", host, json={"booking_id": bid}, expect=[404])
call("POST", "/payments/verify", guest, json={"booking_id": bid, "razorpay_order_id": "x", "razorpay_payment_id": "y", "razorpay_signature": "z"}, expect=[400])
call("POST", "/payments/verify", guest, json={"booking_id": bid, "demo": True})
call("POST", "/payments/order", guest, json={"booking_id": bid}, expect=[400])  # already paid
n = call("GET", "/notifications", host)
assert any(x["type"] == "booking_request" for x in n["items"])
call("POST", f"/bookings/{bid}/accept", host)
call("POST", f"/bookings/{bid}/accept", host, expect=[400])  # already confirmed
gn = call("GET", "/notifications", guest)
assert any(x["type"] == "booking_confirmed" for x in gn["items"]) and gn["unread"] >= 1
call("POST", "/notifications/read-all", guest)
assert call("GET", "/notifications", guest)["unread"] == 0

# cancel with refund (flexible, far future = full refund)
pv = call("GET", f"/bookings/{bid}/cancel-preview", guest)
assert pv["refund_percent"] == 100 or pv["policy"] != "flexible", pv
c = call("POST", f"/bookings/{bid}/cancel", guest, json={"reason": "plans changed"})
assert c["refund"]["status"] == "processed", c
call("POST", f"/bookings/{bid}/cancel", guest, expect=[400])
assert any(r["booking_id"] == bid for r in call("GET", "/admin/refunds", admin))

# host declines a paid request -> full refund
b2 = call("POST", "/bookings", guest, json={"property_id": pid, "check_in": day(210), "check_out": day(211)})
call("POST", "/payments/verify", guest, json={"booking_id": b2["id"], "demo": True})
rj = call("POST", f"/bookings/{b2['id']}/reject", host)
assert rj["refund"]["status"] == "processed" and rj["refund"]["refund_amount"] == b2["total_price"], rj

# unpaid request older than 30 min does not block dates
b3 = call("POST", "/bookings", guest, json={"property_id": pid, "check_in": day(220), "check_out": day(222)})
call("POST", "/bookings", host, json={"property_id": pid, "check_in": day(220), "check_out": day(222)}, expect=[400])  # own property
other = login("priya@gmail.com", "guest123")
call("POST", "/bookings", other, json={"property_id": pid, "check_in": day(220), "check_out": day(222)}, expect=[409])
mdb.bookings.update_one({"_id": __import__("bson").ObjectId(b3["id"])}, {"$set": {"created_at": dt.datetime.now(dt.timezone.utc) - dt.timedelta(hours=1)}})
b4 = call("POST", "/bookings", other, json={"property_id": pid, "check_in": day(220), "check_out": day(222)})
# date-filtered search hides now-booked property only when paid/held
r = call("GET", "/search", params={"check_in": day(220)[:10], "check_out": day(222)[:10], "limit": 100})
assert pid not in [p["id"] for p in r], "held dates should hide the property"

# --- reviews (make a stay in the past)
b5 = call("POST", "/bookings", guest, json={"property_id": pid, "check_in": day(230), "check_out": day(232)})
call("POST", "/payments/verify", guest, json={"booking_id": b5["id"], "demo": True})
call("POST", f"/bookings/{b5['id']}/accept", host)
call("POST", "/reviews", guest, json={"booking_id": b5["id"], "rating": 5, "comment": "Great"}, expect=[400])  # future
from bson import ObjectId
mdb.bookings.update_one({"_id": ObjectId(b5["id"])}, {"$set": {"check_in": day(-5), "check_out": day(-3)}})
call("POST", "/reviews", other, json={"booking_id": b5["id"], "rating": 5, "comment": "nope"}, expect=[404])
call("POST", "/reviews", guest, json={"booking_id": b5["id"], "rating": 9, "comment": "bad"}, expect=[422])
rv = call("POST", "/reviews", guest, json={"booking_id": b5["id"], "rating": 4, "comment": "Lovely stay, clean rooms", "cleanliness": 5})
call("POST", "/reviews", guest, json={"booking_id": b5["id"], "rating": 4, "comment": "again"}, expect=[400])
pr = call("GET", f"/properties/{pid}/reviews")
assert pr["count"] >= 1 and pr["average"]
assert call("GET", f"/properties/{pid}")["review_count"] >= 1
hr = call("GET", "/host/reviews", host)
assert hr["count"] >= 1
call("POST", f"/reviews/{rv['id']}/reply", host, json={"reply": "Thank you!"})
call("POST", f"/reviews/{rv['id']}/reply", other, json={"reply": "x"}, expect=[404])

# --- wishlist
call("POST", f"/wishlist/{pid}", guest)
call("POST", f"/wishlist/{pid}", guest)  # idempotent
assert call("GET", "/wishlist/ids", guest) == [pid]
assert len(call("GET", "/wishlist", guest)) == 1
call("DELETE", f"/wishlist/{pid}", guest)
assert call("GET", "/wishlist/ids", guest) == []
call("POST", "/wishlist/doesnotexist", guest, expect=[404])

# --- uploads
from PIL import Image
buf = io.BytesIO(); Image.new("RGB", (3000, 2000), (200, 100, 50)).save(buf, "PNG")
up = call("POST", "/uploads", host, files={"file": ("big.png", buf.getvalue(), "image/png")})
img = requests.get(up["url"], timeout=10)
assert img.status_code == 200 and img.headers["content-type"] == "image/jpeg"
assert max(Image.open(io.BytesIO(img.content)).size) == 1600
call("POST", "/uploads", host, files={"file": ("x.txt", b"hello", "text/plain")}, expect=[400])
call("POST", "/uploads", files={"file": ("a.png", buf.getvalue(), "image/png")}, expect=[401])
call("GET", "/uploads/000000000000000000000000", expect=[404])

# --- host earnings / stats
e = call("GET", "/host/earnings", host)
assert len(e["trend"]) == 12 and e["commission_percent"] == 15
st = call("GET", "/host/stats", host)
assert "pendingRequests" in st and "unreadMessages" in st
call("GET", "/host/earnings", guest, expect=[403])

# --- admin payouts (b5 is a past, paid, confirmed stay -> payout due)
po = call("GET", "/admin/payouts", admin)
row = next(p for p in po if p["booking_id"] == b5["id"])
assert row["status"] == "pending" and row["net_amount"] > 0, row
call("GET", "/admin/payouts", host, expect=[403])
call("POST", f"/admin/payouts/{b5['id']}/mark-paid", admin, json={"reference": "x"}, expect=[422])
call("POST", f"/admin/payouts/{b5['id']}/mark-paid", host, json={"reference": "UTR123456"}, expect=[403])
call("POST", f"/admin/payouts/{b5['id']}/mark-paid", admin, json={"reference": "UTR123456"})
call("POST", f"/admin/payouts/{b5['id']}/mark-paid", admin, json={"reference": "UTR123456"}, expect=[400])
row = next(p for p in call("GET", "/admin/payouts", admin) if p["booking_id"] == b5["id"])
assert row["status"] == "completed" and row["reference"] == "UTR123456"
item = next(i for i in call("GET", "/host/earnings", host)["items"] if i["booking_id"] == b5["id"])
assert item["status"] == "paid_out"
assert any(n["type"] == "payout" for n in call("GET", "/notifications", host)["items"]), "host payout notification"
ws = call("GET", "/admin/wallet-stats", admin)
assert ws["completedPayouts"] >= row["net_amount"] and ws["refunded"] > 0, ws
ast_ = call("GET", "/admin/stats", admin)
assert ast_["platformRevenue"] > 0 and len(ast_["bookingsOverTime"]) == 7 and ast_["thisWeekBookings"] >= 1, ast_

# --- profile, password change/reset, delete account
call("PUT", "/auth/me", guest, json={"name": "Renamed Guest", "phone": "+919999999999"})
assert call("GET", "/auth/me", guest)["name"] == "Renamed Guest"
call("POST", "/auth/change-password", guest, json={"current_password": "wrong", "new_password": "newpass1"}, expect=[400])
call("POST", "/auth/change-password", guest, json={"current_password": "pass123", "new_password": "newpass1"})
call("POST", "/auth/login", json={"email": email, "password": "newpass1"})
call("POST", "/auth/forgot-password", json={"email": email})
call("POST", "/auth/forgot-password", json={"email": "nobody@nowhere.com"})  # same answer
tok = "testtoken-" + uuid.uuid4().hex
uid = str(mdb.users.find_one({"email": email})["_id"])
mdb.password_resets.insert_one({"token_hash": hashlib.sha256(tok.encode()).hexdigest(), "user_id": uid,
                                "expires_at": (dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=1)).isoformat(), "used": False})
call("POST", "/auth/reset-password", json={"token": "bad", "password": "abcdef"}, expect=[400])
call("POST", "/auth/reset-password", json={"token": tok, "password": "reset123"})
call("POST", "/auth/reset-password", json={"token": tok, "password": "reset124"}, expect=[400])  # one-time
guest = login(email, "reset123")
call("DELETE", "/auth/me", guest, json={"password": "reset123", "confirm": "nope"}, expect=[400])
# guest still has b4? no (b4 belongs to priya). Cancel anything upcoming first:
for t in call("GET", "/bookings/my-trips", guest):
    if t["status"] in ("pending", "confirmed") and t["check_out"] > day(0):
        call("POST", f"/bookings/{t['id']}/cancel", guest)
call("DELETE", "/auth/me", guest, json={"password": "reset123", "confirm": "DELETE"})
call("POST", "/auth/login", json={"email": email, "password": "reset123"}, expect=[400])
call("GET", "/auth/me", guest, expect=[401, 403])

print("\nFAILURES:", len(fails))
for f in fails:
    print(f)
sys.exit(1 if fails else 0)
