"""Push notification API (subscribe, prefs, admin settings). Delivery crypto is checked separately.
    python tests/push_test.py http://127.0.0.1:8001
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


cfg = call("GET", "/push/config").json()
check("config has VAPID public key (65-byte point)", len(cfg.get("web_public_key", "")) in (86, 87, 88), cfg)
check("native push off until Firebase is set", cfg.get("native_enabled") is False, cfg)
check("same key on second call", call("GET", "/push/config").json()["web_public_key"] == cfg["web_public_key"])

tok = call("POST", "/auth/register", json={"email": f"pu{uuid.uuid4().hex[:6]}@t.in", "name": "Kavya Nair", "password": "Passw0rd!x", "role": "guest"}).json()["access_token"]
check("subscribe needs login", call("POST", "/push/subscribe", json={"kind": "web"}).status_code in (401, 403))
bad = call("POST", "/push/subscribe", tok, json={"kind": "web", "subscription": {"endpoint": "http://evil.local/x", "keys": {"p256dh": "a", "auth": "b"}}})
check("http endpoint rejected", bad.status_code == 400, bad.text)
sub = {"endpoint": f"https://fcm.googleapis.com/fcm/send/{uuid.uuid4().hex}", "keys": {"p256dh": "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM", "auth": "tBHItJI5svbpez7KI4CCXg"}}
r = call("POST", "/push/subscribe", tok, json={"kind": "web", "subscription": sub, "platform": "web"})
check("web subscription saved", r.status_code == 200 and r.json()["devices"] == 1, r.text)
r = call("POST", "/push/subscribe", tok, json={"kind": "web", "subscription": sub, "platform": "web"})
check("same subscription not duplicated", r.json()["devices"] == 1, r.text)
r = call("POST", "/push/subscribe", tok, json={"kind": "fcm", "token": "x" * 30, "platform": "android"})
check("fcm token saved", r.json()["devices"] == 2, r.text)
check("bad kind rejected", call("POST", "/push/subscribe", tok, json={"kind": "sms"}).status_code == 400)

p = call("GET", "/push/prefs", tok).json()
check("prefs default all on", all(p["prefs"].values()) and set(p["prefs"]) == {"bookings", "messages", "deals", "hosting"}, p)
p = call("PUT", "/push/prefs", tok, json={"deals": False, "hacker": True}).json()
check("pref saved, unknown ignored", p["prefs"]["deals"] is False and "hacker" not in p["prefs"], p)
check("devices counted", p["devices"] == 2, p)
t = call("POST", "/push/test", tok)
check("test push endpoint answers (no real delivery in sandbox)", t.status_code == 200, t.text)

# a made-up endpoint is refused by the real push service (404/410) and gets cleaned up; if the
# push service could not be reached it is still there and unsubscribe removes it
r = call("POST", "/push/unsubscribe", tok, json={"endpoint": sub["endpoint"]})
check("browser gone after unsubscribe", r.status_code == 200 and call("GET", "/push/prefs", tok).json()["devices"] <= 1, r.text)

check("admin push settings need super admin", call("GET", "/admin/settings/push", tok).status_code == 403)
admin = None
if len(sys.argv) > 2 and sys.argv[2] == "--test-admin":  # local test server only: promote a fresh user
    em = f"ad{uuid.uuid4().hex[:6]}@t.in"
    call("POST", "/auth/register", json={"email": em, "name": "Admin T", "password": "Passw0rd!x", "role": "guest"})
    requests.post(ROOT + "/__test/mongo", json={"coll": "users", "op": "update", "q": {"email": em}, "set": {"role": "super_admin"}}, timeout=10)
    admin = call("POST", "/auth/login", json={"email": em, "password": "Passw0rd!x"}).json().get("access_token")
if admin:
    s = call("GET", "/admin/settings/push", admin).json()
    check("admin view shows web ready", s.get("web_ready") is True, s)
    bad = call("PUT", "/admin/settings/push", admin, json={"fcm_service_account": "{not json"})
    check("bad Firebase JSON rejected", bad.status_code == 400, bad.text)
    s = call("PUT", "/admin/settings/push", admin, json={"enabled": True}).json()
    check("admin can switch on/off", s.get("enabled") is True, s)
else:
    print("(no seed super admin, admin checks skipped)")

print("\nALL PASSED" if not fails else f"\nFAILED {fails}")
sys.exit(1 if fails else 0)
