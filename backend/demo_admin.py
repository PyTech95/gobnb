"""Demo mode only: give the seeded super admin the password from ADMIN_PASSWORD
(or disable it), so the public demo password from seed_samples.py never works online."""
import asyncio, os, secrets
from motor.motor_asyncio import AsyncIOMotorClient
from passlib.context import CryptContext


async def main():
    db = AsyncIOMotorClient(os.environ["MONGO_URL"])[os.environ.get("DB_NAME", "gobnb_db")]
    pw = os.environ.get("ADMIN_PASSWORD") or secrets.token_urlsafe(24)
    email = (os.environ.get("ADMIN_EMAIL") or "superadmin@gobnb.com").strip().lower()
    h = CryptContext(schemes=["bcrypt"], deprecated="auto").hash(pw)
    await db.users.update_many({"role": "super_admin"}, {"$set": {"password": h}})
    if email != "superadmin@gobnb.com":
        await db.users.update_one({"email": "superadmin@gobnb.com"}, {"$set": {"email": email}})
    print("demo admin password set")


asyncio.run(main())
