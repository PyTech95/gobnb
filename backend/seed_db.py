import asyncio
from motor.motor_asyncio import AsyncIOMotorClient
import os
from passlib.context import CryptContext
from datetime import datetime, timezone

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

async def seed():
    mongo_url = os.environ.get('MONGO_URL', "mongodb://localhost:27017")
    client = AsyncIOMotorClient(mongo_url)
    db = client[os.environ.get('DB_NAME', 'gobnb_db')]
    
    # Create Super Admin
    admin_email = "admin@gobnb.com"
    existing = await db.users.find_one({"email": admin_email})
    
    if not existing:
        print("Creating Super Admin...")
        admin = {
            "email": admin_email,
            "name": "Super Admin",
            "password": pwd_context.hash("admin123"),
            "role": "super_admin",
            "created_at": datetime.now(timezone.utc),
            "is_active": True
        }
        await db.users.insert_one(admin)
        print("Super Admin created: admin@gobnb.com / admin123")
    else:
        print("Super Admin already exists")

    client.close()

if __name__ == "__main__":
    asyncio.run(seed())
