"""Create (or reset) the super admin account for a fresh production database.

Usage (with MONGO_URL / DB_NAME set, e.g. in the Render shell):
    python create_admin.py you@yourdomain.com "Your Name"
It asks for the password, so it never appears in shell history.
Do NOT run seed_db.py / seed_samples.py in production: they create demo users with public passwords.
"""
import asyncio
import getpass
import os
import sys
from datetime import datetime, timezone

from motor.motor_asyncio import AsyncIOMotorClient
from passlib.context import CryptContext


async def main():
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(1)
    email = sys.argv[1].strip().lower()
    name = sys.argv[2] if len(sys.argv) > 2 else "Super Admin"
    password = getpass.getpass("New admin password (min 8 chars): ")
    if len(password) < 8 or password != getpass.getpass("Repeat password: "):
        print("Passwords too short or do not match.")
        sys.exit(1)
    db = AsyncIOMotorClient(os.environ.get("MONGO_URL", "mongodb://localhost:27017"))[os.environ.get("DB_NAME", "gobnb_db")]
    pw = CryptContext(schemes=["bcrypt"], deprecated="auto").hash(password)
    res = await db.users.update_one(
        {"email": email},
        {"$set": {"name": name, "password": pw, "role": "super_admin", "is_active": True},
         "$setOnInsert": {"email": email, "created_at": datetime.now(timezone.utc)}},
        upsert=True,
    )
    print(("Created" if res.upserted_id else "Updated") + f" super admin {email}")


if __name__ == "__main__":
    asyncio.run(main())
