"""End-to-end API smoke test.
Run the backend, seed it (python backend/seed_db.py && python backend/seed_samples.py), then:
    python tests/api_smoke_test.py http://localhost:8001/api
"""
import requests, sys, json, datetime as dt, uuid
B = sys.argv[1] if len(sys.argv)>1 else "http://localhost:8001/api"
s = requests.Session()
fails=[]
def call(m, path, tok=None, expect=None, **kw):
    h={"Authorization":f"Bearer {tok}"} if tok else {}
    r=s.request(m, B+path, headers=h, timeout=30, **kw)
    ok = (r.status_code in expect) if expect else r.status_code<400
    tag="OK " if ok else "BAD"
    if not ok: fails.append((m,path,r.status_code,r.text[:200]))
    print(f"{tag} {r.status_code} {m} {path} {'' if ok else r.text[:160]}")
    try: return r.json()
    except: return None
def login(e,p): return call("POST","/auth/login",json={"email":e,"password":p})["access_token"]
admin=login("superadmin@gobnb.com","superadmin123")
host=login("host@gobnb.com","host123")
guest=login("rahul@gmail.com","guest123")
# security
call("POST","/auth/register",json={"email":f"x{uuid.uuid4().hex[:6]}@t.com","name":"X","password":"pass123","role":"super_admin"},expect=[400])
call("POST","/auth/login",json={"email":"host@gobnb.com","password":"wrong"},expect=[400])
newg=call("POST","/auth/register",json={"email":f"g{uuid.uuid4().hex[:6]}@t.com","name":"New Guest","password":"pass123"})
gtok=newg["access_token"]
call("GET","/auth/me",gtok)
# public
props=call("GET","/properties")
call("GET","/properties?location=goa")
pid=props[0]["id"]
call("GET",f"/properties/{pid}")
call("GET","/properties/notanid",expect=[404])
call("GET",f"/properties/{pid}/availability")
# admin endpoints as guest -> 403
admin_gets=["/admin/properties/pending","/admin/stats","/admin/properties","/admin/hosts","/admin/guests","/admin/bookings","/admin/payouts","/admin/wallet-stats","/admin/refunds","/admin/disputes","/admin/sub-admins","/admin/reports/overview"]
for p in admin_gets: call("GET",p,guest,expect=[401,403])
for p in admin_gets: call("GET",p,admin)
call("GET","/admin/properties?status=all",admin); call("GET","/admin/bookings?status=pending",admin)
host_gets=["/host/stats","/host/properties","/bookings/host","/host/ota-connections","/chat/conversations","/conversations","/disputes"]
for p in host_gets: call("GET",p,host)
for p in ["/host/stats","/host/properties","/bookings/host","/host/ota-connections"]: call("GET",p,guest,expect=[403])
call("GET","/bookings/my-trips",guest); call("GET","/conversations",guest); call("GET","/chat/conversations",guest); call("GET","/disputes",guest)
# host creates property -> admin approves -> guest books -> host accepts -> chat
newp=call("POST","/host/properties",host,json={"title":"Smoke Test Villa","description":"d","location":"Goa, India","property_type":"Villa","price_per_night":5000,"images":["https://images.unsplash.com/photo-1564013799919-ab600027ffc6?w=800"],"amenities":["Wifi"],"max_guests":4,"bedrooms":2,"bathrooms":2})
npid=(newp or {}).get("id") or (newp or {}).get("property",{}).get("id")
print("new property id",npid, json.dumps(newp)[:200])
pend=call("GET","/admin/properties/pending",admin)
call("POST",f"/admin/properties/{npid}/approve",admin)
p2=call("GET",f"/properties/{npid}")
bookpid = (p2 or {}).get("id", npid)
ci=(dt.datetime.now(dt.timezone.utc).replace(tzinfo=None)+dt.timedelta(days=60)).isoformat()+"Z"; co=(dt.datetime.now(dt.timezone.utc).replace(tzinfo=None)+dt.timedelta(days=63)).isoformat()+"Z"
b=call("POST","/bookings",gtok,json={"property_id":bookpid,"check_in":ci,"check_out":co,"guests":2})
call("POST","/bookings",guest,json={"property_id":bookpid,"check_in":ci,"check_out":co,"guests":2},expect=[409])
call("POST","/bookings",guest,json={"property_id":bookpid,"check_in":ci,"check_out":co,"guests":99},expect=[400])
bid=b["id"] if b else None
call("GET","/bookings/my-trips",gtok)
call("POST","/payments/verify",gtok,json={"booking_id":bid,"demo":True})
call("POST",f"/bookings/{bid}/accept",guest,expect=[403])
call("POST",f"/bookings/{bid}/accept",host)
conv=call("POST","/conversations",gtok,json={"booking_id":bid})
cid=(conv or {}).get("id")
call("POST","/messages",gtok,json={"conversation_id":cid,"content":"Hello host"})
call("POST","/messages",guest,json={"conversation_id":cid,"content":"intruder"},expect=[403])
call("GET",f"/messages/{cid}",host)
call("POST",f"/messages/{cid}/read",host)
call("GET",f"/conversations/{cid}",host)
# legacy chat
me=call("GET","/auth/me",host)
call("POST","/chat/messages",gtok,json={"receiver_id":me["id"],"content":"hi via chat"})
gme=call("GET","/auth/me",gtok)
call("GET",f"/chat/messages/{gme['id']}",host)
# disputes
call("POST","/disputes",gtok,json={"booking_id":bid,"title":"test","description":"desc"})
ds=call("GET","/admin/disputes",admin)
# seeded booking uuid accept (was crashing)
hb=call("GET","/bookings/host",host)
pending=[x for x in hb if x.get("status")=="pending"]
if pending: call("POST",f"/bookings/{pending[0]['id']}/reject",host)
# host update property
call("PUT",f"/host/properties/{npid}",host,json={**{k:v for k,v in p2.items() if k not in ("id","_id","host_id","is_approved","created_at")},"price_per_night":5500})
# ota
oc=call("POST","/host/ota-connections",host,json={"property_id":npid,"platform":"airbnb","connection_type":"ical","ical_url":"https://example.com/cal.ics"})
call("POST",f"/host/ota-connections/{oc['id']}/sync",host,expect=[200,400,502])
call("GET",f"/host/blocked-dates/{npid}",host)
call("DELETE",f"/host/ota-connections/{oc['id']}",host)
# admin toggles
hosts=call("GET","/admin/hosts",admin)
guests=call("GET","/admin/guests",admin)
gid=gme["id"]
call("POST",f"/admin/guests/{gid}/toggle-status",admin)
call("GET","/auth/me",gtok,expect=[403])
call("POST",f"/admin/guests/{gid}/toggle-status",admin)
sa=call("POST","/admin/sub-admins",admin,json={"email":f"sub{uuid.uuid4().hex[:5]}@gobnb.com","name":"Sub","password":"sub12345","role":"admin","permissions":["bookings"]})
print("\nFAILURES:",len(fails))
for f in fails: print(f)
