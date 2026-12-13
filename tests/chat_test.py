"""Guest <-> host chat: enquiry, photos, reply-to, read receipts, typing, inbox, unread, quick replies,
host reply stats, phone shared only after a confirmed booking.

Needs a running API whose database has the sample listings, plus two test-only helper routes
(/__test/pw sets a password, /__test/mongo reads/updates a collection) — see the local runner.
    python tests/chat_test.py http://127.0.0.1:8001
"""
import sys
import time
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
    h = {"Authorization": f"Bearer {tok}"} if tok else {}
    return requests.request(m, B + path, headers=h, timeout=30, **kw)


def register(role):
    email = f"{role}{uuid.uuid4().hex[:6]}@t.in"
    r = call("POST", "/auth/register", json={"email": email, "name": role.title() + " Tester", "password": "Passw0rd!x", "role": role})
    assert r.status_code < 400, r.text
    return email, r.json()["access_token"]


props = call("GET", "/properties").json()
prop = props[0] if isinstance(props, list) else props["items"][0]
pid = str(prop.get("id") or prop.get("_id"))
host = requests.post(ROOT + "/__test/mongo", json={"coll": "users", "q": {"email": "demo-host@gobnb.co.in"}}).json()[0]
requests.post(ROOT + "/__test/pw", json={"email": "demo-host@gobnb.co.in", "pw": "HostPass123!", "phone": "98765 43210"})
htok = call("POST", "/auth/login", json={"email": "demo-host@gobnb.co.in", "password": "HostPass123!"}).json()["access_token"]
gmail, gtok = register("guest")

# listing page host card
hc = call("GET", f"/properties/{pid}/host-contact").json()
check("host card has name + presence", hc.get("name") and "online" in hc, hc)

base_unread = call("GET", "/chat/unread", htok).json()["unread"]
# enquiry
conv = call("POST", "/conversations/inquiry", gtok, json={"property_id": pid}).json()
cid = conv["id"]
ctx = call("GET", f"/chat/{cid}/context", gtok).json()
check("context: guest sees host + listing card", ctx["my_role"] == "guest" and ctx["listing"]["id"] and ctx["other"]["role"] == "host", ctx)
check("no phone before booking", ctx["contact"] is None, ctx.get("contact"))
check("guest gets no quick replies", ctx["quick_replies"] is None)

r = call("POST", "/messages", gtok, json={"conversation_id": cid, "content": ""})
check("empty message refused", r.status_code == 400, r.status_code)
m1 = call("POST", "/messages", gtok, json={"conversation_id": cid, "content": "Is parking available?"}).json()
check("text message sent", m1.get("content") == "Is parking available?" and m1.get("sender_role") == "guest", m1)

import io
from PIL import Image
_buf = io.BytesIO(); Image.new("RGB", (40, 30), (237, 122, 27)).save(_buf, "PNG"); _buf.seek(0)
up = call("POST", "/uploads", gtok, files={"file": ("a.png", _buf, "image/png")})
check("photo upload", up.status_code == 200, up.text[:200])
url = up.json()["url"]
m2 = call("POST", "/messages", gtok, json={"conversation_id": cid, "attachments": [url, "https://evil.com/x.png"]}).json()
check("photo message keeps only our upload", m2.get("attachments") == [url], m2)

# host side
call("POST", f"/chat/{cid}/typing", htok)
p = call("GET", f"/chat/{cid}/poll", gtok).json()
check("guest sees host typing", p["typing"] is True, p)
check("host online after activity", p["online"] is True, p)

inbox = call("GET", "/chat/inbox", htok).json()
mine = [c for c in inbox if c["id"] == cid]
check("host inbox lists enquiry with unread 2", mine and mine[0]["unread_count"] == 2 and mine[0]["kind"] == "inquiry" and mine[0]["last_message"] == "📷 Photo", mine)
check("unread badge +2", call("GET", "/chat/unread", htok).json()["unread"] == base_unread + 2)

hp = call("GET", f"/chat/{cid}/poll", htok).json()
check("host poll returns both messages", len(hp["messages"]) == 2, hp)
check("unread badge back down", call("GET", "/chat/unread", htok).json()["unread"] == base_unread)
after = hp["messages"][-1]["created_at"]
time.sleep(0.05)
m3 = call("POST", "/messages", htok, json={"conversation_id": cid, "content": "Yes, free parking 🚗", "reply_to": m1["id"]}).json()
check("reply-to quoted", (m3.get("reply_to") or {}).get("content") == "Is parking available?" and m3["sender_role"] == "host", m3)
gp = call("GET", f"/chat/{cid}/poll", gtok, params={"after": m2["created_at"]}).json()
check("guest poll after= returns only the new reply", [m["id"] for m in gp["messages"]] == [m3["id"]], gp["messages"])
check("guest sees its messages read", set(gp["read_ids"]) >= {m1["id"], m2["id"]}, gp["read_ids"])

hctx = call("GET", f"/chat/{cid}/context", htok).json()
check("host gets default quick replies", len(hctx["quick_replies"]) >= 3)
q = call("PUT", "/chat/quick-replies", htok, json={"replies": ["Welcome!", "  ", "Check-in 1 PM"]}).json()
check("quick replies saved & cleaned", q["replies"] == ["Welcome!", "Check-in 1 PM"], q)

hc2 = call("GET", f"/properties/{pid}/host-contact").json()
check("host card fields", "response_rate" in hc2 and "response_time" in hc2, hc2)

# outsider can't read
_, otok = register("guest")
check("outsider blocked from context", call("GET", f"/chat/{cid}/context", otok).status_code == 403)
check("outsider blocked from poll", call("GET", f"/chat/{cid}/poll", otok).status_code == 403)

# booking chat: phone only after confirmation
guest_user = requests.post(ROOT + "/__test/mongo", json={"coll": "users", "q": {"email": gmail}}).json()[0]
requests.post(ROOT + "/__test/pw", json={"email": gmail, "pw": "Passw0rd!x", "phone": "+91 91234 56789"})
bk = {"property_id": pid, "check_in": "2031-03-01T00:00:00", "check_out": "2031-03-03T00:00:00", "guests": 2}
br = call("POST", "/bookings", gtok, json=bk)
check("booking created", br.status_code < 400, br.text[:300])
if br.status_code < 400:
    bid = str(br.json().get("id") or br.json().get("_id"))
    bconv = call("POST", "/conversations", gtok, json={"booking_id": bid}).json()
    c1 = call("GET", f"/chat/{bconv['id']}/context", gtok).json()
    check("booking card present", c1["booking"] and c1["kind"] == "booking", c1)
    check("no phone while pending", c1["contact"] is None or c1["booking"]["status"] in ("confirmed",), c1)
    requests.post(ROOT + "/__test/mongo", json={"coll": "bookings", "op": "update", "q": {"property_id": pid, "guest_id": guest_user["_id"]}, "set": {"status": "confirmed"}})
    c2 = call("GET", f"/chat/{bconv['id']}/context", gtok).json()
    check("guest gets host phone + WhatsApp after confirmation", c2["contact"] and c2["contact"]["whatsapp"] == "https://wa.me/919876543210", c2)
    c3 = call("GET", f"/chat/{bconv['id']}/context", htok).json()
    check("host gets guest phone after confirmation", c3["contact"] and c3["contact"]["phone"] == "+919123456789", c3)

print("\nFAILED:" if fails else "\nALL PASSED", fails)
sys.exit(1 if fails else 0)
