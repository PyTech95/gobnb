"""Sample listings so a fresh GoBnB site does not look empty.

All sample listings belong to one host account ("GoBnB Stays", demo-host@gobnb.co.in, no usable password)
and carry `is_demo: True`. Admin > System Settings has buttons to add or remove them.
Photos are free-licence Unsplash photos (https://unsplash.com/license), hot-linked as Unsplash asks.
"""
import secrets
from datetime import datetime, timezone, timedelta
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException

DEMO_HOST_EMAIL = "demo-host@gobnb.co.in"
U = "https://images.unsplash.com/"
Q = "?auto=format&fit=crop&w=1200&q=75"


def img(pid: str) -> str:
    return f"{U}{pid}{Q}"


# Shared interior / pool shots, mixed into each listing after its own photos
ROOM = [img("photo-1618773928121-c32242e63f39"), img("photo-1611892440504-42a792e24d32"),
        img("photo-1631049307264-da0ec9d70304"), img("photo-1629140727571-9b5c6f6267b4")]
POOL = [img("photo-1613977257365-aaae5a9817ff"), img("photo-1596178067639-5c6e68aea6dc"),
        img("photo-1582610116397-edb318620f90"), img("photo-1551882547-ff40c63fe5fa")]

BASE_AMENITIES = ["WiFi", "Air Conditioning", "TV", "Hot Water", "Power Backup"]

DEMO = [
    dict(key="jaipur-haveli", title="Rajwada Heritage Haveli near Hawa Mahal", property_type="Heritage Stay",
         location="Johari Bazaar, Jaipur, Rajasthan, India - 302003", price=5800, guests=4, beds=2, baths=2,
         rating=4.9, reviews=38, instant=True,
         images=[img("photo-1477587458883-47145ed94245"), img("photo-1524229648276-e66561fe45a9"),
                 img("photo-1599661046289-e31897846e41")] + ROOM[:2],
         amenities=["Breakfast", "Rooftop", "Free Parking"],
         description="A 150-year-old pink sandstone haveli with carved jharokhas, a rooftop with views of the old city, "
                     "and rooms decorated with block-print textiles. Walk to Hawa Mahal and the bazaars; Amber Fort is 25 minutes away."),
    dict(key="jaipur-villa", title="Aravalli View Pool Villa", property_type="Villa",
         location="Amer Road, Jaipur, Rajasthan, India - 302002", price=14500, guests=8, beds=4, baths=4,
         rating=4.8, reviews=21, instant=False,
         images=[POOL[0], img("photo-1661924326425-c14a6426d989"), POOL[2]] + ROOM[1:3],
         amenities=["Private Pool", "Kitchen", "Free Parking", "BBQ Grill", "Garden"],
         description="Private 4-bedroom villa with a pool and lawns at the foot of the Aravalli hills, minutes from Amber Fort and Jal Mahal. "
                     "Ideal for families and friends; cook on request."),
    dict(key="udaipur-lake", title="Lake Pichola Palace View Suites", property_type="Boutique Hotel",
         location="Gangaur Ghat, Udaipur, Rajasthan, India - 313001", price=7200, guests=3, beds=1, baths=1,
         rating=4.9, reviews=64, instant=True,
         images=[img("photo-1589901164570-f9de6556e1c1"), img("photo-1695956353120-54ce5e91632b"),
                 img("photo-1615836245337-f5b9b2303f10")] + ROOM[:2],
         amenities=["Lake View", "Breakfast", "Rooftop Restaurant"],
         description="Wake up to the City Palace across Lake Pichola. Hand-painted suites, a rooftop restaurant for sunset dinners, "
                     "and boat rides from the ghat next door."),
    dict(key="udaipur-homestay", title="Fateh Sagar Family Homestay", property_type="Homestay",
         location="Fateh Sagar Road, Udaipur, Rajasthan, India - 313004", price=2900, guests=4, beds=2, baths=2,
         rating=4.7, reviews=29, instant=True,
         images=[img("photo-1633702738734-443da2c18f3c"), ROOM[2], ROOM[3]],
         amenities=["Home-cooked Meals", "Free Parking", "Garden"],
         description="Stay with a warm Rajasthani family near Fateh Sagar lake. Home-cooked dal baati, cycling to the lakefront and "
                     "tips on the best local food."),
    dict(key="goa-villa", title="Candolim Beach Pool Villa", property_type="Villa",
         location="Candolim, Goa, India - 403515", price=12500, guests=8, beds=4, baths=4,
         rating=4.8, reviews=47, instant=True,
         images=[POOL[1], img("photo-1512343879784-a960bf40e7f2"), POOL[3]] + ROOM[:2],
         amenities=["Private Pool", "Kitchen", "Free Parking", "Beach Access"],
         description="Portuguese-style villa with a private pool, 5 minutes walk from Candolim beach. Spacious living room, "
                     "fully equipped kitchen and a caretaker on site."),
    dict(key="goa-cottage", title="Palolem Palm Beach Cottage", property_type="Cottage",
         location="Palolem, Canacona, Goa, India - 403702", price=3800, guests=2, beds=1, baths=1,
         rating=4.6, reviews=33, instant=True,
         images=[img("photo-1614082242765-7c98ca0f3df3"), img("photo-1582972236019-ea4af5ffe587"), ROOM[3]],
         amenities=["Beach Access", "Breakfast", "Hammock"],
         description="Colourful cottage among the palms, steps from the calm water of Palolem beach. Kayaking, dolphin trips and "
                     "beach shacks right outside."),
    dict(key="manali-cottage", title="Old Manali Snow View Wooden Cottage", property_type="Cottage",
         location="Old Manali, Manali, Himachal Pradesh, India - 175131", price=4200, guests=4, beds=2, baths=2,
         rating=4.8, reviews=52, instant=True,
         images=[img("photo-1646376350957-1b2c1813bcab"), img("photo-1712388430474-ace0c16051e2"),
                 img("photo-1609920658906-8223bd289001")] + ROOM[1:2],
         amenities=["Mountain View", "Heater", "Bonfire", "Kitchen"],
         description="Cedar-wood cottage with snow-peak views, a bonfire area and an apple orchard. 10 minutes walk to Old Manali cafes; "
                     "Solang Valley and Atal Tunnel are a short drive."),
    dict(key="manali-resort", title="Solang Valley Mountain Resort", property_type="Resort",
         location="Solang Valley, Manali, Himachal Pradesh, India - 175131", price=8900, guests=3, beds=1, baths=1,
         rating=4.7, reviews=18, instant=False,
         images=[img("photo-1593181629936-11c609b8db9b"), img("photo-1647604073429-049b4495720b")] + ROOM[:2],
         amenities=["Mountain View", "Restaurant", "Heater", "Free Parking"],
         description="Mountain resort near the Solang ski slopes with valley-view rooms, an in-house restaurant and help booking "
                     "paragliding and snow activities."),
    dict(key="kerala-houseboat", title="Alleppey Premium Houseboat", property_type="Houseboat",
         location="Punnamada, Alappuzha, Kerala, India - 688006", price=9500, guests=4, beds=2, baths=2,
         rating=4.9, reviews=41, instant=True,
         images=[img("photo-1602216056096-3b40cc0c9944"), img("photo-1593693411515-c20261bcad6e"),
                 img("photo-1593693397690-362cb9666fc2")] + ROOM[2:3],
         amenities=["All Meals", "Air Conditioning", "Sun Deck"],
         description="Overnight cruise on the Alleppey backwaters in a private houseboat with crew and chef. Kerala meals, "
                     "sunset on the deck and a night anchored among the paddy fields."),
    dict(key="coorg-estate", title="Coorg Coffee Estate Bungalow", property_type="Homestay",
         location="Madikeri, Coorg, Karnataka, India - 571201", price=5200, guests=6, beds=3, baths=3,
         rating=4.8, reviews=26, instant=True,
         images=[img("photo-1710612198146-77512950a4b7"), img("photo-1560357647-62a43d9897bb"),
                 img("photo-1655128633542-b6b7e86e93b4")] + ROOM[:1],
         amenities=["Plantation Walk", "Home-cooked Meals", "Free Parking", "Garden"],
         description="Colonial bungalow inside a working coffee and pepper estate. Guided plantation walks, waterfalls nearby "
                     "and Kodava home cooking."),
    dict(key="rishikesh-camp", title="Ganga Riverside Camp & Cottages", property_type="Camp",
         location="Shivpuri, Rishikesh, Uttarakhand, India - 249192", price=3200, guests=3, beds=1, baths=1,
         rating=4.6, reviews=35, instant=True,
         images=[img("photo-1720819029162-8500607ae232"), img("photo-1757863816269-435a72e76673"),
                 img("photo-1650341259809-9314b0de9268")],
         amenities=["River View", "All Meals", "Yoga Sessions", "Bonfire"],
         description="Riverside cottages on the Ganga with morning yoga, rafting from the camp beach and evening bonfires. "
                     "Laxman Jhula is 30 minutes away."),
    dict(key="mumbai-apartment", title="Bandra Sea View Studio", property_type="Studio Apartment",
         location="Bandstand, Bandra West, Mumbai, Maharashtra, India - 400050", price=6400, guests=2, beds=1, baths=1,
         rating=4.7, reviews=58, instant=True,
         images=[img("photo-1569758267239-d08deb78bb1a"), ROOM[0], ROOM[1]],
         amenities=["Sea View", "Kitchen", "Lift", "Washing Machine"],
         description="Bright studio facing the Arabian Sea with a view of the Bandra-Worli Sea Link. Cafes, Bandstand promenade "
                     "and Carter Road are at the doorstep."),
]


async def _demo_host(db) -> str:
    from server import get_password_hash
    u = await db.users.find_one({"email": DEMO_HOST_EMAIL})
    if u:
        return str(u["_id"])
    r = await db.users.insert_one({
        "name": "GoBnB Stays", "email": DEMO_HOST_EMAIL, "role": "host", "is_active": True,
        "password": get_password_hash(secrets.token_urlsafe(32)), "phone": None, "is_demo": True,
        "host_verified": True, "created_at": datetime.now(timezone.utc) - timedelta(days=200),
    })
    return str(r.inserted_id)


async def add_demo_listings(db) -> int:
    """Insert the sample listings that are not there yet. Returns how many were added."""
    host_id = await _demo_host(db)
    added = 0
    for n, d in enumerate(DEMO):
        if await db.properties.find_one({"demo_key": d["key"]}):
            continue
        await db.properties.insert_one({
            "host_id": host_id, "is_demo": True, "demo_key": d["key"],
            "title": d["title"], "description": d["description"], "location": d["location"],
            "property_type": d["property_type"], "price_per_night": float(d["price"]),
            "images": d["images"], "amenities": BASE_AMENITIES + d["amenities"],
            "max_guests": d["guests"], "bedrooms": d["beds"], "bathrooms": d["baths"],
            "has_parking": "Free Parking" in d["amenities"], "kitchen_type": "private" if "Kitchen" in d["amenities"] else "shared",
            "check_in_time": "14:00", "check_out_time": "11:00", "cancellation_policy": "flexible",
            "instant_book": d["instant"], "rating_avg": d["rating"], "review_count": d["reviews"],
            "smoke_alarm": True, "fire_extinguisher": True, "first_aid_kit": True,
            "is_approved": True, "status": "active",
            "created_at": datetime.now(timezone.utc) - timedelta(days=120 - n * 7),
        })
        added += 1
    return added


SAMPLE_GUESTS = ["Priya S.", "Rohan M.", "Ananya K.", "Vikram R.", "Sneha P.", "Arjun D.", "Meera N.", "Karan T.",
                 "Isha B.", "Aditya V.", "Neha G.", "Rahul J."]
SAMPLE_COMMENTS = [
    (5, "Spotless rooms and a very helpful host. The location was perfect for exploring, everything was walking distance."),
    (5, "Amazing view from the room and super comfortable beds. Breakfast was tasty. Would book again with family."),
    (4, "Great value for money. Clean, quiet and peaceful. WiFi was good enough to work from here for two days."),
    (5, "The host was very responsive and welcoming, gave us great local tips. Exactly like the photos."),
    (4, "Comfortable and spacious stay in a great location. Check-in was smooth. Kids loved it."),
    (5, "One of the best stays we have had in India. Clean, cozy and the sunset view was beautiful."),
]


async def add_demo_reviews(db) -> int:
    """Sample reviews (marked is_demo, shown as 'Sample review') so the demo listings' review pages are not empty."""
    added = 0
    async for p in db.properties.find({"is_demo": True}, {"_id": 1, "host_id": 1}):
        pid = str(p["_id"])
        if await db.reviews.find_one({"property_id": pid, "is_demo": True}, {"_id": 1}):
            continue
        k = sum(ord(c) for c in pid)
        for i in range(5):
            rating, comment = SAMPLE_COMMENTS[(k + i) % len(SAMPLE_COMMENTS)]
            await db.reviews.insert_one({
                "id": f"demo-{pid}-{i}", "booking_id": None, "property_id": pid, "host_id": p.get("host_id"),
                "guest_id": None, "guest_name": SAMPLE_GUESTS[(k + i * 5) % len(SAMPLE_GUESTS)], "guest_avatar": None,
                "rating": rating, "cleanliness": 5 if rating == 5 else 4, "accuracy": 5, "location": 5 if i % 2 == 0 else 4,
                "value": 4 if i % 3 == 0 else 5, "comment": comment, "host_reply": None, "is_demo": True,
                "created_at": (datetime.now(timezone.utc) - timedelta(days=12 + 23 * i)).isoformat(),
            })
            added += 1
    return added


async def seed_demo_reviews_once(db):
    if await db.settings.find_one({"_id": "demo_reviews"}):
        return
    added = await add_demo_reviews(db)
    await db.settings.update_one({"_id": "demo_reviews"}, {"$set": {"seeded_at": datetime.now(timezone.utc), "added": added}},
                                 upsert=True)


async def remove_demo_listings(db) -> int:
    ids = [str(p["_id"]) async for p in db.properties.find({"is_demo": True}, {"_id": 1})]
    await db.reviews.delete_many({"is_demo": True})
    r = await db.properties.delete_many({"is_demo": True})
    if ids:
        await db.wishlists.delete_many({"property_id": {"$in": ids}})
    return r.deleted_count


async def seed_demo_once(db):
    """Add sample listings once on a new site (owner asked for them on 2026-12-11). Removing them keeps them removed."""
    s = await db.settings.find_one({"_id": "demo_listings"})
    if s:
        return
    added = await add_demo_listings(db)
    await db.settings.update_one({"_id": "demo_listings"}, {"$set": {"seeded_at": datetime.now(timezone.utc), "added": added}},
                                 upsert=True)


router = APIRouter(prefix="/api")


def _admin(user):
    if getattr(user, "role", None) != "super_admin":
        raise HTTPException(status_code=403, detail="Super admin only")


def build_router(get_current_user, db_getter):
    @router.get("/admin/demo-listings")
    async def demo_status(current_user=Depends(get_current_user)):
        _admin(current_user)
        db = db_getter()
        return {"count": await db.properties.count_documents({"is_demo": True}), "available": len(DEMO)}

    @router.post("/admin/demo-listings")
    async def demo_add(current_user=Depends(get_current_user)):
        _admin(current_user)
        db = db_getter()
        added = await add_demo_listings(db)
        await add_demo_reviews(db)
        return {"added": added, "count": await db.properties.count_documents({"is_demo": True})}

    @router.delete("/admin/demo-listings")
    async def demo_remove(current_user=Depends(get_current_user)):
        _admin(current_user)
        db = db_getter()
        n = await remove_demo_listings(db)
        await db.settings.update_one({"_id": "demo_listings"}, {"$set": {"removed_at": datetime.now(timezone.utc)}}, upsert=True)
        return {"removed": n}

    return router
