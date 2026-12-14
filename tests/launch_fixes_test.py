"""Client launch fixes: WhatsApp + SMS OTP (MSG91) and the small logo endpoint.
Run: pip install mongomock-motor && python tests/launch_fixes_test.py
"""
import io, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "backend"))
os.environ.setdefault("MONGO_URL", "mongodb://localhost:27017")
os.environ["ADMIN_EMAIL"] = "admin@test.com"; os.environ["ADMIN_PASSWORD"] = "adminpass123"
import motor.motor_asyncio as m, mongomock_motor
m.AsyncIOMotorClient = mongomock_motor.AsyncMongoMockClient
class FB:
    def __init__(self, *a, **k): pass
m.AsyncIOMotorGridFSBucket = FB
import httpx
from fastapi.testclient import TestClient
from PIL import Image
import server, otp_login, brand

fails = []
def check(name, cond, extra=""):
    print(("OK  " if cond else "BAD ") + name, "" if cond else extra)
    if not cond: fails.append(name)

# ---- fake MSG91
sent = []
mode = {"wa": "ok", "sms": "ok"}
class FakeResp:
    def __init__(self, code, body): self.status_code, self._b, self.text = code, body, str(body)
    def json(self): return self._b
_real_post = httpx.AsyncClient.post
async def fake_post(self, url, *a, **kw):
    if "msg91.com" not in str(url):
        return await _real_post(self, url, *a, **kw)
    ch = "wa" if "whatsapp" in url else "sms"
    sent.append((ch, url, kw))
    if mode[ch] == "ok":
        return FakeResp(200, {"status": "success", "type": "success", "request_id": "x"})
    return FakeResp(400, {"status": "fail", "errors": "template not found"})
httpx.AsyncClient.post = fake_post

with TestClient(server.app) as c:
    admin = {"Authorization": "Bearer " + c.post("/api/auth/login", json={"email": "admin@test.com", "password": "adminpass123"}).json()["access_token"]}

    st = c.get("/api/auth/otp/status").json()
    check("default = demo, no channels", st["demo"] and st["channels"] == [], st)

    r = c.put("/api/admin/settings/sms", headers=admin, json={"msg91_authkey": "AUTHKEY123", "wa_number": "91 98100 00000", "wa_template": "gobnb_login_otp", "wa_lang": "en"})
    check("save WhatsApp settings", r.status_code == 200 and r.json()["wa_template"] == "gobnb_login_otp" and not r.json()["wa_ready"], r.text)
    r = c.post("/api/admin/settings/sms/test", headers=admin, json={"phone": "9876543210", "channel": "whatsapp"})
    check("test WhatsApp ok", r.json().get("ok"), r.text)
    ch, url, kw = sent[-1]
    body = kw["json"]
    tpl = body["payload"]["template"]
    check("WA payload shape", ch == "wa" and body["integrated_number"] == "919810000000" and body["content_type"] == "template"
          and tpl["name"] == "gobnb_login_otp" and tpl["to_and_components"][0]["to"] == ["919876543210"], body)
    code = tpl["to_and_components"][0]["components"]["body_1"]["value"]
    check("WA body + copy button carry the code", len(code) == 6 and tpl["to_and_components"][0]["components"]["button_1"]["value"] == code)
    check("authkey header", kw["headers"]["authkey"] == "AUTHKEY123")

    c.put("/api/admin/settings/sms", headers=admin, json={"wa_enabled": True})
    st = c.get("/api/auth/otp/status").json()
    check("WhatsApp only -> live, not demo", st["enabled"] and not st["demo"] and st["channels"] == ["whatsapp"], st)

    r = c.post("/api/auth/otp/send", json={"phone": "9876500001"})
    check("send via WhatsApp", r.status_code == 200 and r.json()["channel"] == "whatsapp" and "demo_code" not in r.json(), r.text)
    wa_code = sent[-1][2]["json"]["payload"]["template"]["to_and_components"][0]["components"]["body_1"]["value"]
    r = c.post("/api/auth/otp/verify", json={"phone": "9876500001", "otp": wa_code, "name": "Asha Verma"})
    check("verify WhatsApp code signs in", r.status_code == 200 and (r.json().get("access_token") or r.json().get("need_details")), r.text)

    # both channels, WhatsApp failing -> SMS fallback
    c.put("/api/admin/settings/sms", headers=admin, json={"msg91_template_id": "TPL1", "enabled": True})
    st = c.get("/api/auth/otp/status").json()
    check("both channels", st["channels"] == ["whatsapp", "sms"], st)
    mode["wa"] = "fail"
    r = c.post("/api/auth/otp/send", json={"phone": "9876500002"})
    check("WhatsApp fails -> SMS fallback", r.status_code == 200 and r.json()["channel"] == "sms", r.text)
    mode["wa"] = "ok"
    r = c.post("/api/auth/otp/send", json={"phone": "9876500003", "channel": "sms"})
    check("user picks SMS", r.json().get("channel") == "sms" and sent[-1][0] == "sms", r.text)
    mode["sms"] = "fail"; mode["wa"] = "fail"
    r = c.post("/api/auth/otp/send", json={"phone": "9876500004"})
    check("both fail -> 502", r.status_code == 502, r.text)
    mode["sms"] = "ok"; mode["wa"] = "ok"
    r = c.post("/api/admin/settings/sms/test", headers=admin, json={"phone": "98765", "channel": "whatsapp"})
    check("bad phone rejected", r.status_code == 400, r.text)
    check("guest cannot read sms settings", c.get("/api/admin/settings/sms").status_code in (401, 403))

    # ---- logo
    img = Image.new("RGBA", (1334, 1241), (0, 0, 0, 0))
    for x in range(100, 1200):
        for y in range(80, 90):
            img.putpixel((x, y), (237, 122, 27, 255))
    buf = io.BytesIO(); img.save(buf, "PNG")
    r = c.post("/api/admin/settings/brand/logo", headers=admin, files={"file": ("l.png", buf.getvalue(), "image/png")})
    check("upload logo", r.status_code == 200, r.text)
    big = c.get("/api/brand/logo")
    small = c.get("/api/brand/logo?w=256")
    w, h = Image.open(io.BytesIO(small.content)).size
    check("original untouched", Image.open(io.BytesIO(big.content)).size == (1334, 1241))
    check("small logo 256 wide, border trimmed", small.status_code == 200 and w == 256 and h < 10, (w, h))
    check("small is lighter", len(small.content) < len(big.content))
    check("w is bucketed", Image.open(io.BytesIO(c.get("/api/brand/logo?w=100").content)).size[0] == 128)

print("\nFAILED:" if fails else "\nALL PASSED", fails if fails else "")
sys.exit(1 if fails else 0)
