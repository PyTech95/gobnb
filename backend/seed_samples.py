import asyncio
from motor.motor_asyncio import AsyncIOMotorClient
import os
from passlib.context import CryptContext
from datetime import datetime, timezone, timedelta
from bson import ObjectId
from uuid import uuid4
import random

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

async def seed():
    mongo_url = os.environ.get('MONGO_URL', "mongodb://localhost:27017")
    client = AsyncIOMotorClient(mongo_url)
    db = client[os.environ.get('DB_NAME', 'gobnb_db')]
    
    # Clean up existing data (except users and approved properties)
    print("Setting up seed data...")

    # 1. Create Sample Host
    host_email = "host@gobnb.com"
    host_pass = "host123"
    
    existing_host = await db.users.find_one({"email": host_email})
    host_id = None
    
    if not existing_host:
        print("Creating Sample Host...")
        host = {
            "email": host_email,
            "name": "Sample Resort Owner",
            "password": pwd_context.hash(host_pass),
            "role": "host",
            "avatar_url": "https://images.unsplash.com/photo-1560250097-0b93528c311a",
            "created_at": datetime.now(timezone.utc),
            "is_active": True
        }
        res = await db.users.insert_one(host)
        host_id = str(res.inserted_id)
        print(f"Host Created: {host_email} / {host_pass}")
    else:
        host_id = str(existing_host['_id'])
        print("Sample Host already exists")

    # 2. Create Super Admin if not exists
    admin_email = "superadmin@gobnb.com"
    admin_pass = "superadmin123"
    
    existing_admin = await db.users.find_one({"email": admin_email})
    if not existing_admin:
        print("Creating Super Admin...")
        admin = {
            "email": admin_email,
            "name": "Super Administrator",
            "password": pwd_context.hash(admin_pass),
            "role": "super_admin",
            "avatar_url": None,
            "created_at": datetime.now(timezone.utc),
            "is_active": True
        }
        await db.users.insert_one(admin)
        print(f"Admin Created: {admin_email} / {admin_pass}")
    else:
        print("Super Admin already exists")

    # 3. Create Sample Guests
    sample_guests = [
        {"name": "Rahul Sharma", "email": "rahul@gmail.com"},
        {"name": "Priya Patel", "email": "priya@gmail.com"},
        {"name": "Amit Kumar", "email": "amit@gmail.com"},
        {"name": "Sneha Reddy", "email": "sneha@gmail.com"},
        {"name": "Vikram Singh", "email": "vikram@gmail.com"},
    ]
    
    guest_ids = []
    for guest_data in sample_guests:
        existing_guest = await db.users.find_one({"email": guest_data["email"]})
        if not existing_guest:
            guest = {
                "email": guest_data["email"],
                "name": guest_data["name"],
                "password": pwd_context.hash("guest123"),
                "role": "guest",
                "avatar_url": None,
                "created_at": datetime.now(timezone.utc),
                "is_active": True
            }
            res = await db.users.insert_one(guest)
            guest_ids.append(str(res.inserted_id))
            print(f"Guest Created: {guest_data['name']}")
        else:
            guest_ids.append(str(existing_guest['_id']))
    
    # 4. Get existing properties

    # 2. Create 10 Sample Properties with WORKING High-Quality Images (Unsplash with Params)
    # Using params like ?auto=format&fit=crop&w=800&q=80 to ensure they load
    
    base_params = "?auto=format&fit=crop&w=800&q=80"
    
    properties = [
        {
            "title": "Tranquil Zen Resort",
            "description": "Escape to a peaceful sanctuary nestled in the mountains. Features traditional architecture, hot springs, and meditation gardens.",
            "location": "Manali, India",
            "price_per_night": 15000,
            "property_type": "Resort",
            "images": [
                f"https://images.unsplash.com/photo-1571896349842-6e5a513e610a{base_params}", 
                f"https://images.unsplash.com/photo-1582719508461-905c673771fd{base_params}"
            ],
            "max_guests": 4,
            "bedrooms": 2,
            "bathrooms": 2,
            "amenities": ["Hot Spring", "Garden", "WiFi", "Breakfast"]
        },
        {
            "title": "Azure Coastal Villa",
            "description": "Luxurious beachfront villa with infinity pool and private beach access. Perfect for large families or group retreats.",
            "location": "Goa, India",
            "price_per_night": 45000,
            "property_type": "Villa",
            "images": [
                f"https://images.unsplash.com/photo-1613490493576-7fde63acd811{base_params}", 
                f"https://images.unsplash.com/photo-1512917774080-9991f1c4c750{base_params}"
            ],
            "max_guests": 10,
            "bedrooms": 5,
            "bathrooms": 6,
            "amenities": ["Pool", "Beach Access", "Chef", "Gym"]
        },
        {
            "title": "Rustic Heritage Homestay",
            "description": "Experience authentic local living in this restored 100-year-old wooden house. Home-cooked meals included.",
            "location": "Coorg, India",
            "price_per_night": 3500,
            "property_type": "Homestay",
            "images": [
                f"https://images.unsplash.com/photo-1598928506311-c55ded91a20c{base_params}", 
                f"https://images.unsplash.com/photo-1596394516093-501ba68a0ba6{base_params}"
            ],
            "max_guests": 2,
            "bedrooms": 1,
            "bathrooms": 1,
            "amenities": ["Breakfast", "WiFi", "Patio"]
        },
        {
            "title": "Urban Chic Studio",
            "description": "Modern industrial-style studio in the heart of the city. Walking distance to cafes, galleries, and nightlife.",
            "location": "Bangalore, India",
            "price_per_night": 6500,
            "property_type": "Studio Apartment",
            "images": [
                f"https://images.unsplash.com/photo-1502672260266-1c1ef2d93688{base_params}", 
                f"https://images.unsplash.com/photo-1522708323590-d24dbb6b0267{base_params}"
            ],
            "max_guests": 2,
            "bedrooms": 1,
            "bathrooms": 1,
            "amenities": ["WiFi", "Kitchen", "Work Space"]
        },
        {
            "title": "Boutique Jungle Hideaway",
            "description": "Exclusive boutique stays in the canopy. Eco-friendly pods with luxury amenities and bird-watching tours.",
            "location": "Wayanad, India",
            "price_per_night": 12000,
            "property_type": "Boutique Homestay",
            "images": [
                f"https://images.unsplash.com/photo-1587061949409-02df41d5e562{base_params}", 
                f"https://images.unsplash.com/photo-1449844908441-8829872d2607{base_params}"
            ],
            "max_guests": 2,
            "bedrooms": 1,
            "bathrooms": 1,
            "amenities": ["Eco-friendly", "Tours", "Breakfast"]
        },
        {
            "title": "Snowy Peaks Chalet",
            "description": "Cozy timber resort chalet with ski-in/ski-out access. Fireplace, sauna, and panoramic mountain views.",
            "location": "Gulmarg, India",
            "price_per_night": 25000,
            "property_type": "Resort",
            "images": [
                f"https://images.unsplash.com/photo-1517694712202-14dd9538aa97{base_params}", 
                f"https://images.unsplash.com/photo-1510798831971-661eb04b3739{base_params}"
            ],
            "max_guests": 6,
            "bedrooms": 3,
            "bathrooms": 2,
            "amenities": ["Ski-in/out", "Sauna", "Fireplace"]
        },
        {
            "title": "Minimalist Loft Studio",
            "description": "Clean lines and open spaces defined this artist's loft. High ceilings and abundant natural light.",
            "location": "Mumbai, India",
            "price_per_night": 8000,
            "property_type": "Studio Apartment",
            "images": [
                f"https://images.unsplash.com/photo-1505691938895-1758d7feb511{base_params}", 
                f"https://images.unsplash.com/photo-1554995207-c18c203602cb{base_params}"
            ],
            "max_guests": 2,
            "bedrooms": 1,
            "bathrooms": 1,
            "amenities": ["WiFi", "Art Studio", "Kitchen"]
        },
        {
            "title": "Tuscan Style Vineyard Villa",
            "description": "Sprawling stone villa surrounded by vineyards. Includes wine tasting cellar and outdoor pizza oven.",
            "location": "Nashik, India",
            "price_per_night": 35000,
            "property_type": "Villa",
            "images": [
                f"https://images.unsplash.com/photo-1523217582562-09d0def993a6{base_params}", 
                f"https://images.unsplash.com/photo-1564013799919-ab600027ffc6{base_params}"
            ],
            "max_guests": 12,
            "bedrooms": 6,
            "bathrooms": 5,
            "amenities": ["Pool", "Vineyard", "Pizza Oven"]
        },
        {
            "title": "Colonial Boutique Manor",
            "description": "Stay in a piece of history. A colonial manor converted into a boutique homestay with antique furnishings.",
            "location": "Pondicherry, India",
            "price_per_night": 18000,
            "property_type": "Boutique Homestay",
            "images": [
                f"https://images.unsplash.com/photo-1568605114967-8130f3a36994{base_params}", 
                f"https://images.unsplash.com/photo-1599619351208-3e6c839d6828{base_params}"
            ],
            "max_guests": 4,
            "bedrooms": 2,
            "bathrooms": 2,
            "amenities": ["History Tour", "Garden", "Breakfast"]
        },
        {
            "title": "Lakeside Glamping Resort",
            "description": "Luxury tents on the edge of a pristine lake. All the comforts of a hotel with the spirit of camping.",
            "location": "Udaipur, India",
            "price_per_night": 14000,
            "property_type": "Resort",
            "images": [
                f"https://images.unsplash.com/photo-1526491109672-74740652028d{base_params}", 
                f"https://images.unsplash.com/photo-1478131143081-80f7f84ca84d{base_params}"
            ],
            "max_guests": 2,
            "bedrooms": 1,
            "bathrooms": 1,
            "amenities": ["Lake Access", "Kayaks", "Bonfire"]
        }
    ]

    print("Seeding properties...")
    for prop in properties:
        if await db.properties.find_one({"title": prop["title"]}):
            print(f"Exists: {prop['title']}")
            continue
        prop["host_id"] = host_id
        prop["created_at"] = datetime.now(timezone.utc)
        prop["is_approved"] = True 
        await db.properties.insert_one(prop)
        print(f"Created: {prop['title']} ({prop['property_type']})")

    properties = await db.properties.find({"is_approved": True}).to_list(100)
    print(f"Found {len(properties)} approved properties")
    
    # 5. Create Sample Bookings if not exist
    existing_bookings = await db.bookings.count_documents({})
    if existing_bookings < 5 and len(properties) > 0 and len(guest_ids) > 0:
        print("Creating Sample Bookings...")
        
        statuses = ["confirmed", "pending", "completed", "cancelled"]
        
        for i in range(min(8, len(properties))):
            prop = properties[i % len(properties)]
            guest_id = guest_ids[i % len(guest_ids)]
            
            check_in = datetime.now(timezone.utc) + timedelta(days=random.randint(1, 30))
            check_out = check_in + timedelta(days=random.randint(2, 7))
            nights = (check_out - check_in).days
            
            prop_id = prop.get('id') or str(prop.get('_id'))
            
            booking = {
                "id": str(uuid4()),
                "property_id": prop_id,
                "guest_id": guest_id,
                "host_id": host_id,
                "check_in": check_in.isoformat(),
                "check_out": check_out.isoformat(),
                "nights": nights,
                "guests": random.randint(1, prop.get('max_guests', 4)),
                "total_price": prop.get('price_per_night', 5000) * nights,
                "status": statuses[i % len(statuses)],
                "created_at": datetime.now(timezone.utc).isoformat()
            }
            
            await db.bookings.insert_one(booking)
            print(f"Booking Created: {prop.get('title', 'Property')} - {booking['status']}")
    else:
        print(f"Bookings already exist: {existing_bookings}")


    client.close()
    print("Seeding Complete!")

if __name__ == "__main__":
    asyncio.run(seed())
