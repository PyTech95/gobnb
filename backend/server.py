from fastapi import FastAPI, APIRouter, HTTPException, Depends, Request, status, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.sessions import SessionMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, ConfigDict, EmailStr, BeforeValidator, AliasChoices
from typing import List, Optional, Annotated, Dict, Any
import os
import logging
from datetime import datetime, timedelta, timezone
import jwt
from passlib.context import CryptContext
import uuid
from dotenv import load_dotenv
from pathlib import Path
from google.oauth2 import id_token
from google.auth.transport import requests as google_requests
from bson import ObjectId
import json
import asyncio

# Setup
ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# Logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# DB Setup
mongo_url = os.environ.get('MONGO_URL', "mongodb://localhost:27017").strip()
if "://" not in mongo_url:  # Render gives "host:port" for a private service
    mongo_url = "mongodb://" + mongo_url
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ.get('DB_NAME', 'gobnb_db')]

# App Setup
app = FastAPI(title="GoBnB API")

# Security
SECRET_KEY = os.environ.get("JWT_SECRET") or os.environ.get("SECRET_KEY") or "supersecretkey"
if SECRET_KEY == "supersecretkey":
    logging.getLogger(__name__).warning("JWT_SECRET is not set; using an insecure default. Set it in production!")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24 * 30  # 30 days: keeps app users signed in

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

# CORS
# CORS_ORIGINS: comma-separated website origins, or "*" for any.
# The Android/iOS app (Capacitor) calls the API from these local origins.
NATIVE_APP_ORIGINS = ["capacitor://localhost", "https://localhost", "http://localhost", "ionic://localhost"]
_cors_env = os.environ.get("CORS_ORIGINS", "*").strip()
if _cors_env == "*" or not _cors_env:
    cors_origins = ["*"]
else:
    cors_origins = [(o if "://" in o else "https://" + o) for o in
                    (o.strip().rstrip("/") for o in _cors_env.split(",")) if o]
    cors_origins += ["http://localhost:3000"] + NATIVE_APP_ORIGINS

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=cors_origins != ["*"],
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Search-Location"],
)

app.add_middleware(SessionMiddleware, secret_key=SECRET_KEY)

# --- WebSocket Connection Manager ---
class ConnectionManager:
    def __init__(self):
        # Dict of user_id -> list of WebSocket connections
        self.active_connections: Dict[str, List[WebSocket]] = {}
    
    async def connect(self, websocket: WebSocket, user_id: str):
        await websocket.accept()
        if user_id not in self.active_connections:
            self.active_connections[user_id] = []
        self.active_connections[user_id].append(websocket)
        logger.info(f"WebSocket connected: user {user_id}")
    
    def disconnect(self, websocket: WebSocket, user_id: str):
        if user_id in self.active_connections:
            if websocket in self.active_connections[user_id]:
                self.active_connections[user_id].remove(websocket)
            if not self.active_connections[user_id]:
                del self.active_connections[user_id]
        logger.info(f"WebSocket disconnected: user {user_id}")
    
    async def send_personal_message(self, message: dict, user_id: str):
        """Send message to a specific user"""
        if user_id in self.active_connections:
            for connection in self.active_connections[user_id]:
                try:
                    await connection.send_json(message)
                except Exception as e:
                    logger.error(f"Error sending to {user_id}: {e}")
    
    async def broadcast_to_conversation(self, message: dict, user_ids: List[str]):
        """Broadcast message to all users in a conversation"""
        for user_id in user_ids:
            await self.send_personal_message(message, user_id)

ws_manager = ConnectionManager()

# --- Models ---
PyObjectId = Annotated[str, BeforeValidator(str)]

class UserBase(BaseModel):
    email: EmailStr
    name: str
    role: str = "guest"
    avatar_url: Optional[str] = None

class UserCreate(UserBase):
    password: Optional[str] = None
    phone: Optional[str] = None

class User(UserBase):
    phone: Optional[str] = None
    permissions: Optional[List[str]] = None  # sub-admins (role "admin") only
    id: Optional[PyObjectId] = Field(default=None, validation_alias=AliasChoices("id", "_id"))
    is_active: bool = True
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    model_config = ConfigDict(populate_by_name=True, arbitrary_types_allowed=True)

class PropertyCreate(BaseModel):
    title: str
    description: str
    location: str
    # Map pin and address parts from the host wizard (so "Edit" can fill them back in)
    latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    longitude: Optional[float] = Field(default=None, ge=-180, le=180)
    address: Optional[str] = None
    city: Optional[str] = None
    state: Optional[str] = None
    pincode: Optional[str] = None
    landmark: Optional[str] = None
    property_type: str = "Homestay" # Resort, Homestay, Boutique Homestay, Studio Apartment, Villa
    price_per_night: float
    weekend_price: Optional[float] = None
    # Long-stay discounts in % (7+ nights = weekly, 28+ nights = monthly)
    weekly_discount: Optional[float] = Field(default=None, ge=0, le=90)
    monthly_discount: Optional[float] = Field(default=None, ge=0, le=90)
    # GoBnB AI Pricing: nightly price follows demand, kept between min and max
    ai_pricing: Optional[bool] = False
    ai_min_price: Optional[float] = Field(default=None, ge=0, le=1000000)
    ai_max_price: Optional[float] = Field(default=None, ge=0, le=1000000)
    images: List[str] = []
    amenities: List[str] = []
    max_guests: int
    bedrooms: int
    bathrooms: int
    balconies: Optional[int] = 0
    floor_number: Optional[int] = 0
    lift_available: Optional[str] = "no"
    kitchen_type: Optional[str] = "shared"
    has_terrace: Optional[bool] = False
    has_parking: Optional[bool] = False
    # Society NOC Compliance
    is_society_flat: Optional[bool] = False
    has_society_noc: Optional[bool] = False
    noc_document_url: Optional[str] = None
    # House Rules
    check_in_time: Optional[str] = "14:00"
    check_out_time: Optional[str] = "11:00"
    pets_allowed: Optional[bool] = False
    # India stay tags (MakeMyTrip / OYO filters): unmarried couples welcome, local ID (same-city guests) accepted
    couple_friendly: Optional[bool] = False
    local_id_accepted: Optional[bool] = False
    child_friendly: Optional[bool] = True
    # Pay part now, rest at the property (host opts in)
    part_payment: Optional[bool] = False
    # Day use (OYO / Goibibo hourly stays): a daytime slot without the night
    day_use: Optional[bool] = False
    day_use_price: Optional[float] = Field(default=None, ge=0)
    day_use_hours: Optional[str] = "11:00-17:00"
    smoking_allowed: Optional[bool] = False
    parties_allowed: Optional[bool] = False
    # Safety Features
    smoke_alarm: Optional[bool] = False
    carbon_monoxide_alarm: Optional[bool] = False
    fire_extinguisher: Optional[bool] = False
    first_aid_kit: Optional[bool] = False
    cancellation_policy: Optional[str] = "flexible"
    # Instant Book: a paid booking is confirmed at once, without waiting for the host
    instant_book: Optional[bool] = False
    # Arrival guide (shown only to the host and to guests with a confirmed booking)
    arrival_instructions: Optional[str] = None
    wifi_name: Optional[str] = None
    wifi_password: Optional[str] = None
    parking_instructions: Optional[str] = None
    house_manual: Optional[str] = None
    custom_rules: Optional[List[str]] = None

ARRIVAL_FIELDS = ("arrival_instructions", "wifi_name", "wifi_password", "parking_instructions", "house_manual")

async def optional_user(request: Request):
    """The signed-in user if a valid token was sent, else None."""
    try:
        return await get_current_user(request)
    except HTTPException:
        return None

class Property(BaseModel):
    id: Optional[PyObjectId] = Field(default=None, validation_alias=AliasChoices("id", "_id"))
    host_id: str
    property_type: str = "Homestay"
    title: str
    description: str
    location: str
    # Map pin and address parts from the host wizard (so "Edit" can fill them back in)
    latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    longitude: Optional[float] = Field(default=None, ge=-180, le=180)
    address: Optional[str] = None
    city: Optional[str] = None
    state: Optional[str] = None
    pincode: Optional[str] = None
    landmark: Optional[str] = None
    price_per_night: float
    weekend_price: Optional[float] = None
    # Long-stay discounts in % (7+ nights = weekly, 28+ nights = monthly)
    weekly_discount: Optional[float] = Field(default=None, ge=0, le=90)
    monthly_discount: Optional[float] = Field(default=None, ge=0, le=90)
    # GoBnB AI Pricing: nightly price follows demand, kept between min and max
    ai_pricing: Optional[bool] = False
    ai_min_price: Optional[float] = Field(default=None, ge=0, le=1000000)
    ai_max_price: Optional[float] = Field(default=None, ge=0, le=1000000)
    images: List[str] = []
    amenities: List[str] = []
    max_guests: int
    bedrooms: int
    bathrooms: int
    balconies: Optional[int] = 0
    floor_number: Optional[int] = 0
    lift_available: Optional[str] = "no"
    kitchen_type: Optional[str] = "shared"
    has_terrace: Optional[bool] = False
    has_parking: Optional[bool] = False
    # Society NOC Compliance
    is_society_flat: Optional[bool] = False
    has_society_noc: Optional[bool] = False
    noc_document_url: Optional[str] = None
    # House Rules
    check_in_time: Optional[str] = "14:00"
    check_out_time: Optional[str] = "11:00"
    pets_allowed: Optional[bool] = False
    # India stay tags (MakeMyTrip / OYO filters): unmarried couples welcome, local ID (same-city guests) accepted
    couple_friendly: Optional[bool] = False
    local_id_accepted: Optional[bool] = False
    child_friendly: Optional[bool] = True
    # Pay part now, rest at the property (host opts in)
    part_payment: Optional[bool] = False
    # Day use (OYO / Goibibo hourly stays): a daytime slot without the night
    day_use: Optional[bool] = False
    day_use_price: Optional[float] = Field(default=None, ge=0)
    day_use_hours: Optional[str] = "11:00-17:00"
    smoking_allowed: Optional[bool] = False
    parties_allowed: Optional[bool] = False
    # Safety Features
    smoke_alarm: Optional[bool] = False
    carbon_monoxide_alarm: Optional[bool] = False
    fire_extinguisher: Optional[bool] = False
    first_aid_kit: Optional[bool] = False
    cancellation_policy: Optional[str] = "flexible"
    instant_book: Optional[bool] = False
    rating_avg: Optional[float] = None
    review_count: Optional[int] = 0
    is_approved: bool = False
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    model_config = ConfigDict(populate_by_name=True, arbitrary_types_allowed=True)

class BookingCreate(BaseModel):
    property_id: str
    check_in: datetime
    check_out: datetime
    guests: Optional[int] = 1
    booking_type: Optional[str] = "night"  # "night" or "day_use"

class Booking(BaseModel):
    id: Optional[PyObjectId] = Field(default=None, validation_alias=AliasChoices("id", "_id"))
    property_id: str
    guest_id: str
    host_id: str
    check_in: datetime
    check_out: datetime
    guests: Optional[int] = 1
    nights: Optional[int] = None
    subtotal: Optional[float] = None
    service_fee: Optional[float] = None
    nights_total: Optional[float] = None
    discount_percent: Optional[float] = None
    discount_amount: Optional[float] = None
    coupon_code: Optional[str] = None
    coupon_discount: Optional[float] = None
    coins_used: Optional[int] = None
    total_price: float
    payment_status: Optional[str] = None
    booking_type: Optional[str] = "night"
    day_use_hours: Optional[str] = None
    status: str = "pending"
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    model_config = ConfigDict(populate_by_name=True, arbitrary_types_allowed=True)

# Chat/Messaging Models
class MessageCreate(BaseModel):
    conversation_id: str
    content: str = ""
    attachments: Optional[List[str]] = None  # photo URLs from POST /api/uploads
    reply_to: Optional[str] = None  # id of the message being answered

class Message(BaseModel):
    id: Optional[str] = None
    conversation_id: str
    sender_id: str
    sender_name: str
    sender_role: str  # 'host' or 'guest'
    content: str
    is_read: bool = False
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class ConversationCreate(BaseModel):
    booking_id: str

class Conversation(BaseModel):
    id: Optional[str] = None
    booking_id: str
    property_id: str
    property_name: str
    property_image: Optional[str] = None
    host_id: str
    host_name: str
    guest_id: str
    guest_name: str
    last_message: Optional[str] = None
    last_message_time: Optional[datetime] = None
    unread_count: int = 0
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class Token(BaseModel):
    access_token: str
    token_type: str
    user: User

# --- Helpers ---

def oid(value):
    """Return an ObjectId when the value is a valid one, else the raw value.
    Lets queries like {"_id": oid(x)} safely handle UUID-style ids without raising."""
    if isinstance(value, ObjectId):
        return value
    if isinstance(value, str) and ObjectId.is_valid(value):
        return ObjectId(value)
    return value


def verify_password(plain_password, hashed_password):
    return pwd_context.verify(plain_password, hashed_password)

def get_password_hash(password):
    return pwd_context.hash(password)

def create_access_token(data: dict, expires_delta: Optional[timedelta] = None):
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.now(timezone.utc) + expires_delta
    else:
        expire = datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt

async def get_current_user(request: Request):
    auth_header = request.headers.get("Authorization")
    if not auth_header:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        scheme, token = auth_header.split()
        if scheme.lower() != 'bearer':
             raise HTTPException(status_code=401, detail="Invalid auth scheme")
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        email: str = payload.get("sub")
        if email is None:
            raise HTTPException(status_code=401, detail="Invalid token")
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Could not validate credentials")
    
    user = await db.users.find_one({"email": email})
    if user is None:
        raise HTTPException(status_code=401, detail="User not found")
    if user.get('is_active') is False:
        raise HTTPException(status_code=403, detail="Account is deactivated")
    
    user['id'] = str(user['_id'])
    return User(**user)


# ---- Admin access control -------------------------------------------------
# Super admin can do everything. A sub-admin (role "admin") only gets the
# sections a super admin ticked for them. Settings, keys and sub-admin
# management stay super-admin only.
ADMIN_PERMISSIONS = {
    "property_approval": "Approve / reject listings",
    "host_management": "Hosts (view, block)",
    "guest_management": "Guests (view, block)",
    "bookings": "Bookings and invoices",
    "payouts": "Payouts, wallet and refunds",
    "disputes": "Chats and disputes",
    "support": "Support inbox",
    "host_verification": "Host document verification",
    "reports": "Dashboard, reports and visitor analytics",
}


def has_perm(user, perm: str) -> bool:
    if user is None:
        return False
    if user.role == "super_admin":
        return True
    return user.role == "admin" and perm in (user.permissions or [])


def require_perm(user, perm: str):
    if user is None or user.role not in ("super_admin", "admin"):
        raise HTTPException(status_code=403, detail="Admin access required")
    if not has_perm(user, perm):
        raise HTTPException(status_code=403, detail=f"You do not have access to {ADMIN_PERMISSIONS.get(perm, perm).lower()}. Ask the super admin.")


def prop_query(property_id: str) -> dict:
    """Match a property by its Mongo _id or its legacy UUID `id` field."""
    return {"$or": [{"_id": oid(property_id)}, {"id": property_id}]}

def _to_utc(value):
    if isinstance(value, str):
        try:
            value = datetime.fromisoformat(value.replace("Z", "+00:00"))
        except ValueError:
            return None
    if isinstance(value, datetime) and value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value if isinstance(value, datetime) else None

async def _has_date_conflict(property_id: str, check_in: datetime, check_out: datetime, exclude_id=None) -> bool:
    """True if the dates overlap an active booking or an OTA-blocked range (optionally ignoring one booking)."""
    q = {"property_id": property_id, "status": {"$in": ["pending", "confirmed"]}}
    if exclude_id is not None:
        q["_id"] = {"$ne": exclude_id}
    existing = await db.bookings.find(q).to_list(2000)
    blocked = await db.blocked_dates.find({"property_id": property_id}).to_list(2000)
    hold_from = datetime.now(timezone.utc) - timedelta(minutes=30)
    def holds_dates(b):
        # An unpaid request holds the dates for 30 minutes while the guest pays.
        if b.get("payment_status") == "unpaid" and b.get("status") == "pending":
            created = _to_utc(b.get("created_at"))
            return bool(created and created > hold_from)
        return True
    ranges = [(b.get("check_in"), b.get("check_out")) for b in existing if holds_dates(b)]
    ranges += [(b.get("start_date"), b.get("end_date")) for b in blocked]
    for start, end in ranges:
        start, end = _to_utc(start), _to_utc(end)
        if start and end and check_in.date() < end.date() and start.date() < check_out.date():
            return True
    return False

async def _has_date_conflict_excluding(booking: dict) -> bool:
    """Is another confirmed booking already on these dates?"""
    others = await db.bookings.find({
        "property_id": booking.get("property_id"), "status": "confirmed", "_id": {"$ne": booking["_id"]}
    }).to_list(2000)
    ci, co = _to_utc(booking.get("check_in")), _to_utc(booking.get("check_out"))
    for b in others:
        s, e = _to_utc(b.get("check_in")), _to_utc(b.get("check_out"))
        if s and e and ci and co and ci.date() < e.date() and s.date() < co.date():
            return True
    return False

# --- Routes ---

api_router = APIRouter(prefix="/api")

@api_router.get("/")
async def root():
    return {"message": "GoBnB API is running"}

@api_router.get("/health")
async def health():
    """Used by the hosting platform to check the API and database are up."""
    try:
        await db.command("ping")
        return {"status": "ok", "database": "ok"}
    except Exception as e:
        logger.error(f"Health check DB error: {e}")
        raise HTTPException(status_code=503, detail="Database unavailable")

# Auth
@api_router.post("/auth/register", response_model=Token)
async def register(user_in: UserCreate):
    existing_user = await db.users.find_one({"email": user_in.email.lower()})
    if existing_user:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    # Public sign-up may only create guest or host accounts.
    # Admin accounts must be created by a super admin (see /admin/sub-admins).
    if user_in.role not in ("guest", "host"):
        raise HTTPException(status_code=400, detail="Invalid role")
    if not user_in.password or len(user_in.password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters")
    user_dict = user_in.model_dump()
    user_dict['email'] = user_in.email.lower()
    user_dict['name'] = (user_in.name or '').strip()
    if not user_dict['name']:
        raise HTTPException(status_code=400, detail="Please enter your name")
    user_dict['is_active'] = True
    if user_in.password:
        user_dict['password'] = get_password_hash(user_in.password)
    
    user_dict['created_at'] = datetime.now(timezone.utc)
    new_user = await db.users.insert_one(user_dict)
    
    created_user = await db.users.find_one({"_id": new_user.inserted_id})
    created_user['id'] = str(created_user['_id'])
    try:
        from mailer import welcome_email
        asyncio.create_task(welcome_email(dict(created_user)))
    except Exception as e:
        logger.error(f"welcome email failed: {e}")
    
    access_token = create_access_token(data={"sub": created_user['email'], "role": created_user['role']})
    
    return {"access_token": access_token, "token_type": "bearer", "user": User(**created_user)}

@api_router.post("/auth/login")
async def login(data: Dict[str, str]):
    email = data.get("email")
    password = data.get("password")
    
    if not email or not password:
        raise HTTPException(status_code=400, detail="Email and password are required")
    email = email.strip().lower()
    user = await db.users.find_one({"email": email})
    if not user or not user.get('password') or not verify_password(password, user['password']):
        raise HTTPException(status_code=400, detail="Incorrect email or password")
    if user.get('is_active') is False:
        raise HTTPException(status_code=403, detail="Account is deactivated. Please contact support.")
    
    user['id'] = str(user['_id'])
    access_token = create_access_token(data={"sub": user['email'], "role": user['role']})
    
    return {"access_token": access_token, "token_type": "bearer", "user": User(**user)}

@api_router.post("/auth/google/callback")
async def google_auth(credential: Dict[str, str]):
    token = credential.get("credential")
    try:
        client_id = os.environ.get("GOOGLE_CLIENT_ID")
        if not client_id or client_id == "YOUR_GOOGLE_CLIENT_ID":
            # Without a configured client id we cannot verify the token audience.
            raise HTTPException(status_code=503, detail="Google sign-in is not configured")

        idinfo = id_token.verify_oauth2_token(token, google_requests.Request(), client_id)
        
        email = idinfo['email']
        name = idinfo.get('name', 'User')
        picture = idinfo.get('picture')
        
        user = await db.users.find_one({"email": email})
        
        if not user:
            new_user = {
                "email": email,
                "name": name,
                "avatar_url": picture,
                "role": "guest",
                "created_at": datetime.now(timezone.utc),
                "is_active": True
            }
            res = await db.users.insert_one(new_user)
            user = await db.users.find_one({"_id": res.inserted_id})
        
        user['id'] = str(user['_id'])
        access_token = create_access_token(data={"sub": user['email'], "role": user['role']})
        
        return {"access_token": access_token, "token_type": "bearer", "user": User(**user)}
        
    except HTTPException:
        raise
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid Google Token")
    except Exception as e:
        logger.error(f"Google Auth Error: {str(e)}")
        raise HTTPException(status_code=400, detail="Authentication failed")

@api_router.get("/auth/me", response_model=User)
async def read_users_me(current_user: User = Depends(get_current_user)):
    return current_user

# Property
@api_router.get("/properties")
async def get_properties(
    skip: int = 0, 
    limit: int = 20, 
    location: Optional[str] = None
):
    query = {"is_approved": True}
    if location:
        query["location"] = {"$regex": location, "$options": "i"}
        
    cursor = db.properties.find(query).skip(skip).limit(limit)
    properties = await cursor.to_list(length=limit)
    
    results = []
    from ai_pricing import apply_public_price
    for p in properties:
        await apply_public_price(p)
        p['id'] = str(p['_id'])
        del p['_id']
        results.append(p)
    return results

@api_router.get("/properties/{property_id}")
async def get_property(property_id: str, request: Request):
    # Try to find by ObjectId first
    prop = None
    try:
        prop = await db.properties.find_one(prop_query(property_id))
    except:
        pass
    
    # If not found, try by string id field
    if not prop:
        prop = await db.properties.find_one({"id": property_id})
        
    if not prop:
        raise HTTPException(status_code=404, detail="Property not found")
    
    prop['id'] = str(prop.get('_id', prop.get('id', property_id)))
    if '_id' in prop:
        del prop['_id']
    viewer = await optional_user(request) if request.headers.get("Authorization") else None
    is_owner = viewer and (str(viewer.id) == prop.get('host_id') or viewer.role == 'super_admin')
    if not is_owner:
        for k in ARRIVAL_FIELDS + ("noc_document_url",):
            prop.pop(k, None)
        if not prop.get('is_approved'):
            raise HTTPException(status_code=404, detail="Property not found")
        from ai_pricing import apply_public_price
        await apply_public_price(prop)
    # Public host card for the listing page (name, photo, member since; no contact details).
    try:
        host = await db.users.find_one({"_id": ObjectId(prop.get('host_id'))}) if prop.get('host_id') else None
    except Exception:
        host = None
    if host:
        joined = host.get('created_at')
        prop['host'] = {
            "name": host.get('name') or 'Host',
            "avatar_url": host.get('avatar_url'),
            "joined_year": joined.year if isinstance(joined, datetime) else None,
            "listings": await db.properties.count_documents({"host_id": prop.get('host_id'), "is_approved": True}),
        }
    return prop

@api_router.post("/properties", response_model=Property)
async def create_property(prop: PropertyCreate, current_user: User = Depends(get_current_user)):
    if current_user.role != "host" and current_user.role != "super_admin":
        raise HTTPException(status_code=403, detail="Only hosts can list properties")
    
    prop_dict = prop.model_dump(exclude={"id", "created_at"})
    prop_dict['host_id'] = str(current_user.id)
    prop_dict['created_at'] = datetime.now(timezone.utc)
    prop_dict['is_approved'] = False
    
    new_prop = await db.properties.insert_one(prop_dict)
    created_prop = await db.properties.find_one({"_id": new_prop.inserted_id})
    created_prop['id'] = str(created_prop['_id'])
    
    return Property(**created_prop)

# Booking
@api_router.post("/bookings", response_model=Booking)
async def create_booking(booking: BookingCreate, current_user: User = Depends(get_current_user)):
    booking_dict = booking.model_dump(exclude={"id", "created_at", "status"})
    booking_dict['guest_id'] = str(current_user.id)
    booking_dict['created_at'] = datetime.now(timezone.utc)
    booking_dict['status'] = "pending"
    
    prop = await db.properties.find_one({"$or": [{"_id": oid(booking_dict['property_id'])}, {"id": booking_dict['property_id']}]})
    if not prop or not prop.get('is_approved'):
        raise HTTPException(status_code=404, detail="Property not found")
    if prop.get('host_id') == str(current_user.id):
        raise HTTPException(status_code=400, detail="You cannot book your own property")
    guests = booking_dict.get('guests') or 1
    if guests < 1 or (prop.get('max_guests') and guests > prop['max_guests']):
        raise HTTPException(status_code=400, detail=f"This property allows up to {prop.get('max_guests')} guests")
    booking_dict['property_id'] = str(prop['_id'])
        
    booking_dict['host_id'] = prop['host_id']
    
    # Simple calculation
    check_in = booking_dict['check_in']
    check_out = booking_dict['check_out']
    
    # Ensure TZ aware
    if check_in.tzinfo is None:
        check_in = check_in.replace(tzinfo=timezone.utc)
    if check_out.tzinfo is None:
        check_out = check_out.replace(tzinfo=timezone.utc)
        
    day_use = booking_dict.get('booking_type') == 'day_use'
    if day_use:
        if not prop.get('day_use') or not prop.get('day_use_price'):
            raise HTTPException(status_code=400, detail="This stay does not offer day use")
        # A day-use slot holds that date (stored as one date step, so an overnight check-in that day clashes
        # but a guest checking out that morning does not).
        check_in = check_in.replace(hour=0, minute=0, second=0, microsecond=0)
        check_out = check_in + timedelta(days=1)
    else:
        booking_dict['booking_type'] = 'night'
    nights = (check_out - check_in).days
    if nights < 1:
        raise HTTPException(status_code=400, detail="Minimum 1 night stay")
    if check_in.date() < datetime.now(timezone.utc).date():
        raise HTTPException(status_code=400, detail="Check-in date cannot be in the past")
    if await _has_date_conflict(booking_dict['property_id'], check_in, check_out):
        raise HTTPException(status_code=409, detail="These dates are not available. Please choose different dates.")
    booking_dict['check_in'] = check_in
    booking_dict['check_out'] = check_out
    booking_dict['nights'] = nights
        
    from features import price_breakdown, get_pay_settings
    ps = await get_pay_settings()
    per_night = [float(prop['day_use_price'])] if day_use else await nightly_prices(prop, check_in.date(), nights)
    nights_total = sum(per_night)
    disc_pct = 0 if day_use else stay_discount_percent(prop, nights)
    disc_amount = round(nights_total * disc_pct / 100, 2)
    booking_dict.update(price_breakdown(nights_total - disc_amount, 1, ps.fee_pct, ps.commission_pct))
    booking_dict.update(nights_total=round(nights_total, 2), discount_percent=disc_pct, discount_amount=disc_amount)
    booking_dict['payment_status'] = "unpaid"
    if day_use:
        booking_dict['day_use_hours'] = prop.get('day_use_hours') or "11:00-17:00"
    
    new_booking = await db.bookings.insert_one(booking_dict)
    created_booking = await db.bookings.find_one({"_id": new_booking.inserted_id})
    created_booking['id'] = str(created_booking['_id'])
    
    return Booking(**created_booking)

@api_router.get("/bookings/my-trips")
async def get_my_trips(current_user: User = Depends(get_current_user)):
    cursor = db.bookings.find({"guest_id": str(current_user.id)})
    bookings = await cursor.to_list(length=100)
    results = []
    for b in bookings:
        b['id'] = str(b['_id'])
        del b['_id']  # Remove _id to avoid serialization issues
        # Fetch property details
        try:
            prop = await db.properties.find_one({"$or": [{"id": b.get('property_id')}, {"_id": oid(b.get('property_id'))}]})
            if prop:
                b['property_name'] = prop.get('title', 'Unknown Property')
                b['property_location'] = prop.get('location', 'Unknown Location')
                b['property_image'] = prop.get('images', ['https://images.unsplash.com/photo-1564013799919-ab600027ffc6?w=400'])[0] if prop.get('images') else 'https://images.unsplash.com/photo-1564013799919-ab600027ffc6?w=400'
                b['cancellation_policy'] = prop.get('cancellation_policy', 'flexible')
        except:
            pass
        b['has_review'] = bool(await db.reviews.find_one({"booking_id": b['id']}, {"_id": 1}))
        results.append(b)
    results.sort(key=lambda x: str(x.get('check_in')), reverse=True)
    return results

@api_router.get("/bookings/host")
async def get_host_bookings(current_user: User = Depends(get_current_user)):
    if current_user.role not in ["host", "super_admin"]:
         raise HTTPException(status_code=403, detail="Not authorized")
         
    cursor = db.bookings.find({"host_id": str(current_user.id)})
    bookings = await cursor.to_list(length=100)
    results = []
    for b in bookings:
        b['id'] = str(b['_id'])
        del b['_id']  # Remove _id to avoid serialization issues
        # Fetch property details for image
        try:
            prop = await db.properties.find_one({"$or": [{"id": b.get('property_id')}, {"_id": oid(b.get('property_id'))}]})
            if prop:
                b['property_name'] = prop.get('title', 'Unknown Property')
                b['property_image'] = prop.get('images', ['https://images.unsplash.com/photo-1564013799919-ab600027ffc6?w=400'])[0] if prop.get('images') else 'https://images.unsplash.com/photo-1564013799919-ab600027ffc6?w=400'
        except:
            pass
        # Fetch guest details
        try:
            guest = await db.users.find_one({"$or": [{"id": b.get('guest_id')}, {"_id": oid(b.get('guest_id'))}]})
            if guest:
                b['guest_name'] = guest.get('name', 'Unknown Guest')
                b['guest_avatar'] = guest.get('avatar_url')
                b['guest_phone'] = guest.get('phone', '+91 XXXXX XXXXX')
        except:
            pass
        results.append(b)
    return results

# Booking Accept/Reject Endpoints
@api_router.post("/bookings/{booking_id}/accept")
async def accept_booking(booking_id: str, current_user: User = Depends(get_current_user)):
    if current_user.role not in ["host", "super_admin"]:
        raise HTTPException(status_code=403, detail="Not authorized")
    
    # Try to find booking by id or _id
    booking = await db.bookings.find_one({"$or": [{"id": booking_id}, {"_id": oid(booking_id)}]})
    
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")
    
    # Verify host owns this booking
    if current_user.role == "host" and booking.get('host_id') != str(current_user.id):
        raise HTTPException(status_code=403, detail="Not authorized to accept this booking")
    
    if booking.get('status') != 'pending':
        raise HTTPException(status_code=400, detail=f"This booking is already {booking.get('status')}")
    if booking.get('payment_status') == 'unpaid':
        raise HTTPException(status_code=400, detail="The guest has not paid yet. You can accept after payment.")
    if await _has_date_conflict_excluding(booking):
        raise HTTPException(status_code=409, detail="These dates are already taken by another confirmed booking")
    
    result = await db.bookings.update_one(
        {"_id": booking["_id"]},
        {"$set": {"status": "confirmed", "confirmed_at": datetime.now(timezone.utc).isoformat()}}
    )
    
    if result.modified_count == 0:
        raise HTTPException(status_code=400, detail="Failed to accept booking")
    
    from features import notify
    from auto_payouts import schedule_transfer
    await schedule_transfer({**booking, "status": "confirmed"})
    prop = await db.properties.find_one(prop_query(str(booking.get('property_id'))))
    await notify(booking.get('guest_id'), "booking_confirmed", "Booking confirmed!",
                 f"Your stay at {(prop or {}).get('title', 'the property')} is confirmed.", "/dashboard", email=False)
    try:
        from mailer import booking_status_email
        await booking_status_email(booking, "confirmed")
    except Exception as e:
        logger.error(f"accept email failed: {e}")
    return {"message": "Booking accepted successfully", "status": "confirmed"}

@api_router.post("/bookings/{booking_id}/reject")
async def reject_booking(booking_id: str, current_user: User = Depends(get_current_user)):
    if current_user.role not in ["host", "super_admin"]:
        raise HTTPException(status_code=403, detail="Not authorized")
    
    # Try to find booking by id or _id
    booking = await db.bookings.find_one({"$or": [{"id": booking_id}, {"_id": oid(booking_id)}]})
    
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")
    
    # Verify host owns this booking
    if current_user.role == "host" and booking.get('host_id') != str(current_user.id):
        raise HTTPException(status_code=403, detail="Not authorized to reject this booking")
    
    if booking.get('status') != 'pending':
        raise HTTPException(status_code=400, detail=f"This booking is already {booking.get('status')}")
    result = await db.bookings.update_one(
        {"_id": booking["_id"]},
        {"$set": {"status": "rejected"}}
    )
    
    if result.modified_count == 0:
        raise HTTPException(status_code=400, detail="Failed to reject booking")
    
    from features import notify, refund_booking, _ensure_breakdown
    booking = await _ensure_breakdown(booking)
    refund = await refund_booking(booking, booking.get('total_price', 0), "Host declined the request", str(current_user.id))
    prop = await db.properties.find_one(prop_query(str(booking.get('property_id'))))
    msg = f"The host could not accept your request for {(prop or {}).get('title', 'the property')}."
    if refund.get('status') == 'processed':
        msg += f" Your full payment of ₹{refund['refund_amount']:,.0f} is being refunded."
    await notify(booking.get('guest_id'), "booking_declined", "Booking request declined", msg, "/dashboard", email=False)
    try:
        from mailer import booking_status_email
        await booking_status_email(booking, "declined", msg)
    except Exception as e:
        logger.error(f"decline email failed: {e}")
    return {"message": "Booking rejected", "status": "rejected", "refund": refund}

# ==================== CHAT/MESSAGING ENDPOINTS ====================

@api_router.post("/conversations")
async def create_or_get_conversation(data: ConversationCreate, current_user: User = Depends(get_current_user)):
    """Create a new conversation or get existing one for a booking"""
    booking_id = data.booking_id
    
    # Find the booking
    booking = await db.bookings.find_one({"$or": [{"id": booking_id}, {"_id": oid(booking_id)}]})
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")
    
    # Check if user is part of this booking
    user_id = str(current_user.id)
    if user_id != booking.get('guest_id') and user_id != booking.get('host_id') and current_user.role != 'super_admin':
        raise HTTPException(status_code=403, detail="Not authorized")
    
    # Check if conversation already exists
    existing = await db.conversations.find_one({"booking_id": str(booking.get('_id', booking_id))})
    if existing:
        # Use the stored UUID id, or fall back to _id
        if not existing.get('id'):
            existing['id'] = str(existing['_id'])
        if '_id' in existing:
            del existing['_id']
        return existing
    
    # Get property details
    prop = await db.properties.find_one({"$or": [{"id": booking.get('property_id')}, {"_id": oid(booking.get('property_id'))}]})
    property_name = prop.get('title', 'Property') if prop else 'Property'
    property_image = prop.get('images', [])[0] if prop and prop.get('images') else None
    
    # Get host details
    host = await db.users.find_one({"$or": [{"id": booking.get('host_id')}, {"_id": oid(booking.get('host_id'))}]})
    host_name = host.get('name', 'Host') if host else 'Host'
    
    # Get guest details
    guest = await db.users.find_one({"$or": [{"id": booking.get('guest_id')}, {"_id": oid(booking.get('guest_id'))}]})
    guest_name = guest.get('name', 'Guest') if guest else 'Guest'
    
    # Create conversation
    conversation = {
        "id": str(uuid.uuid4()),
        "booking_id": str(booking.get('_id', booking_id)),
        "property_id": str(booking.get('property_id')),
        "property_name": property_name,
        "property_image": property_image,
        "host_id": str(booking.get('host_id')),
        "host_name": host_name,
        "guest_id": str(booking.get('guest_id')),
        "guest_name": guest_name,
        "last_message": None,
        "last_message_time": None,
        "unread_count": 0,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.conversations.insert_one(conversation)
    
    # Remove MongoDB _id before returning
    if '_id' in conversation:
        del conversation['_id']
    
    return conversation

class InquiryCreate(BaseModel):
    property_id: str


@api_router.post("/conversations/inquiry")
async def create_or_get_inquiry(data: InquiryCreate, current_user: User = Depends(get_current_user)):
    """Chat with the host before booking (Airbnb "Message host"): one conversation per guest + listing."""
    prop = await db.properties.find_one(prop_query(data.property_id))
    if not prop:
        raise HTTPException(status_code=404, detail="Listing not found")
    user_id = str(current_user.id)
    host_id = str(prop.get('host_id') or '')
    if not host_id:
        raise HTTPException(status_code=400, detail="This listing has no host to message")
    if host_id == user_id:
        raise HTTPException(status_code=400, detail="This is your own listing")
    property_id = str(prop.get('id') or prop.get('_id'))
    existing = await db.conversations.find_one({"property_id": property_id, "guest_id": user_id, "kind": "inquiry"})
    if existing:
        existing['id'] = existing.get('id') or str(existing['_id'])
        existing.pop('_id', None)
        return existing
    host = await db.users.find_one({"$or": [{"id": host_id}, {"_id": oid(host_id)}]})
    images = prop.get('images') or []
    conversation = {
        "id": str(uuid.uuid4()),
        "kind": "inquiry",
        "booking_id": None,
        "property_id": property_id,
        "property_name": prop.get('title', 'Property'),
        "property_image": images[0] if images else None,
        "host_id": host_id,
        "host_name": (host or {}).get('name', 'Host'),
        "guest_id": user_id,
        "guest_name": current_user.name,
        "last_message": None,
        "last_message_time": None,
        "unread_count": 0,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.conversations.insert_one(conversation)
    conversation.pop('_id', None)
    return conversation


@api_router.get("/conversations")
async def get_my_conversations(current_user: User = Depends(get_current_user)):
    """Get all conversations for the current user"""
    user_id = str(current_user.id)
    
    # Find conversations where user is either host or guest
    cursor = db.conversations.find({
        "$or": [{"host_id": user_id}, {"guest_id": user_id}]
    }).sort("last_message_time", -1)
    
    conversations = await cursor.to_list(length=100)
    results = []
    
    for conv in conversations:
        conv['id'] = conv.get('id') or str(conv['_id'])
        if '_id' in conv:
            del conv['_id']
        
        # Calculate unread count for this user
        unread = await db.messages.count_documents({
            "conversation_id": conv['id'],
            "sender_id": {"$ne": user_id},
            "is_read": False
        })
        conv['unread_count'] = unread
        results.append(conv)
    
    return results

@api_router.get("/conversations/{conversation_id}")
async def get_conversation(conversation_id: str, current_user: User = Depends(get_current_user)):
    """Get a specific conversation"""
    conv = await db.conversations.find_one({"$or": [{"id": conversation_id}, {"_id": oid(conversation_id) if len(conversation_id) == 24 else None}]})
    
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")
    
    user_id = str(current_user.id)
    if user_id != conv.get('host_id') and user_id != conv.get('guest_id') and current_user.role != 'super_admin':
        raise HTTPException(status_code=403, detail="Not authorized")
    
    conv['id'] = conv.get('id') or str(conv['_id'])
    if '_id' in conv:
        del conv['_id']
    
    return conv

@api_router.post("/messages")
async def send_message(data: MessageCreate, current_user: User = Depends(get_current_user)):
    """Send a message in a conversation"""
    conversation_id = data.conversation_id
    
    # Find the conversation
    conv = await db.conversations.find_one({"$or": [{"id": conversation_id}, {"_id": oid(conversation_id) if len(conversation_id) == 24 else None}]})
    
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")
    
    user_id = str(current_user.id)
    if user_id != conv.get('host_id') and user_id != conv.get('guest_id') and current_user.role != 'super_admin':
        raise HTTPException(status_code=403, detail="Not authorized to send message")
    from safety import blocked_between
    other_id = conv.get('guest_id') if user_id == conv.get('host_id') else conv.get('host_id')
    if current_user.role != 'super_admin' and await blocked_between(user_id, str(other_id)):
        raise HTTPException(status_code=403, detail="You can't message this person because one of you has blocked the other.")
    
    content = (data.content or "").strip()[:4000]
    attachments = [u for u in (data.attachments or []) if isinstance(u, str) and "/api/uploads/" in u and len(u) < 500][:6]
    if not content and not attachments:
        raise HTTPException(status_code=400, detail="Message is empty")
    reply_to = None
    if data.reply_to:
        ref = await db.messages.find_one({"id": data.reply_to, "conversation_id": conv.get('id') or str(conv['_id'])})
        if ref:
            reply_to = {"id": ref["id"], "sender_name": ref.get("sender_name"),
                        "content": (ref.get("content") or ("📷 Photo" if ref.get("attachments") else ""))[:160]}
    preview = content or ("📷 Photo" if len(attachments) == 1 else f"📷 {len(attachments)} photos")
    # Create message
    message = {
        "id": str(uuid.uuid4()),
        "conversation_id": conv.get('id') or str(conv['_id']),
        "sender_id": user_id,
        "sender_name": current_user.name,
        "sender_role": "host" if user_id == conv.get('host_id') else ("guest" if user_id == conv.get('guest_id') else current_user.role),
        "content": content,
        "attachments": attachments,
        "reply_to": reply_to,
        "is_read": False,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.messages.insert_one(message)
    
    # Remove MongoDB _id before returning
    if '_id' in message:
        del message['_id']
    
    from features import notify
    recipient = conv.get('guest_id') if user_id == conv.get('host_id') else conv.get('host_id')
    # Email at most once per 30 minutes per conversation, so a chat doesn't flood the inbox.
    mail_key = f"msgmail:{conv.get('id') or conv.get('_id')}:{recipient}"
    recent = await db.settings.find_one({"_id": mail_key})
    send_mail_now = not recent or _to_utc(recent.get("at")) < datetime.now(timezone.utc) - timedelta(minutes=30)
    if send_mail_now:
        await db.settings.update_one({"_id": mail_key}, {"$set": {"at": datetime.now(timezone.utc)}}, upsert=True)
    await notify(recipient, "message", f"New message from {current_user.name}", preview[:140],
                 "/host/dashboard?tab=messages" if recipient == conv.get('host_id') else "/dashboard?view=messages", email=send_mail_now)
    
    # Update conversation's last message
    await db.conversations.update_one(
        {"$or": [{"id": conversation_id}, {"_id": oid(conversation_id) if len(conversation_id) == 24 else None}]},
        {
            "$set": {
                "last_message": preview[:100],  # Truncate for preview
                "last_message_time": datetime.now(timezone.utc).isoformat()
            }
        }
    )
    
    return message

@api_router.get("/messages/{conversation_id}")
async def get_messages(conversation_id: str, current_user: User = Depends(get_current_user)):
    """Get all messages in a conversation"""
    # Find the conversation
    conv = await db.conversations.find_one({"$or": [{"id": conversation_id}, {"_id": oid(conversation_id) if len(conversation_id) == 24 else None}]})
    
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")
    
    user_id = str(current_user.id)
    if user_id != conv.get('host_id') and user_id != conv.get('guest_id') and current_user.role != 'super_admin':
        raise HTTPException(status_code=403, detail="Not authorized")
    
    conv_id = conv.get('id') or str(conv['_id'])
    
    # Get messages
    cursor = db.messages.find({"conversation_id": conv_id}).sort("created_at", 1)
    messages = await cursor.to_list(length=500)
    
    results = []
    for msg in messages:
        msg['id'] = msg.get('id') or str(msg['_id'])
        if '_id' in msg:
            del msg['_id']
        results.append(msg)
    
    # Mark messages as read
    await db.messages.update_many(
        {"conversation_id": conv_id, "sender_id": {"$ne": user_id}, "is_read": False},
        {"$set": {"is_read": True}}
    )
    
    return results

@api_router.post("/messages/{conversation_id}/read")
async def mark_messages_read(conversation_id: str, current_user: User = Depends(get_current_user)):
    """Mark all messages in a conversation as read"""
    user_id = str(current_user.id)
    
    # Find the conversation
    conv = await db.conversations.find_one({"$or": [{"id": conversation_id}, {"_id": oid(conversation_id) if len(conversation_id) == 24 else None}]})
    
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")
    
    conv_id = conv.get('id') or str(conv['_id'])
    
    # Mark messages from other user as read
    result = await db.messages.update_many(
        {"conversation_id": conv_id, "sender_id": {"$ne": user_id}, "is_read": False},
        {"$set": {"is_read": True}}
    )
    
    return {"marked_read": result.modified_count}

# Admin
@api_router.get("/admin/properties/pending", response_model=List[Property])
async def get_pending_properties(current_user: User = Depends(get_current_user)):
    require_perm(current_user, "property_approval")
    
    cursor = db.properties.find({"is_approved": False})
    properties = await cursor.to_list(length=100)
    
    results = []
    for p in properties:
        # Preserve existing id field if it exists (UUID from /host/properties)
        # Otherwise use _id converted to string (for properties from /properties)
        if 'id' not in p or not p['id']:
            p['id'] = str(p['_id'])
        # Remove _id to avoid serialization issues
        del p['_id']
        results.append(p)
    return results

@api_router.post("/admin/properties/{property_id}/approve")
async def approve_property(property_id: str, current_user: User = Depends(get_current_user)):
    require_perm(current_user, "property_approval")
    
    # Try to find property by UUID first (for properties created via /host/properties)
    result = await db.properties.update_one(
        {"id": property_id},
        {"$set": {"is_approved": True}}
    )
    
    # If not found by UUID, try by ObjectId (for properties created via /properties)
    if result.modified_count == 0:
        try:
            result = await db.properties.update_one(
                {"_id": oid(property_id)},
                {"$set": {"is_approved": True}}
            )
        except:
            pass
    
    if result.modified_count == 0:
        raise HTTPException(status_code=404, detail="Property not found")
        
    from features import notify
    approved = await db.properties.find_one(prop_query(property_id))
    if approved:
        await notify(approved.get('host_id'), "listing_approved", "Your listing is live!",
                     f"\"{approved.get('title')}\" was approved and guests can now book it.", "/host/dashboard")
    return {"message": "Property approved successfully"}

@api_router.post("/admin/properties/{property_id}/reject")
async def reject_property(property_id: str, current_user: User = Depends(get_current_user)):
    require_perm(current_user, "property_approval")
    
    # Try to find property by UUID first (for properties created via /host/properties)
    existing_property = await db.properties.find_one({"id": property_id})
    
    # If not found by UUID, try by ObjectId (for properties created via /properties)
    if not existing_property:
        try:
            existing_property = await db.properties.find_one(prop_query(property_id))
        except:
            pass
    
    if not existing_property:
        raise HTTPException(status_code=404, detail="Property not found")
    
    # Delete the rejected property using the same query logic
    if existing_property.get('id'):
        result = await db.properties.delete_one({"id": property_id})
    else:
        result = await db.properties.delete_one({"_id": oid(property_id)})
    
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Property not found")
        
    from features import notify
    await notify(existing_property.get('host_id'), "listing_rejected", "Listing not approved",
                 f"\"{existing_property.get('title')}\" was not approved. Please check the details and submit again.", "/host/dashboard")
    return {"message": "Property rejected and removed"}

# Super Admin Stats
@api_router.get("/admin/properties")
async def get_admin_properties(status: str = "all", current_user: User = Depends(get_current_user)):
    require_perm(current_user, "property_approval")
    
    query = {}
    if status == "pending":
        query["is_approved"] = False
    elif status == "approved":
        query["is_approved"] = True
    
    properties = await db.properties.find(query).to_list(100)
    results = []
    for p in properties:
        # Preserve existing id field if it exists (UUID from /host/properties)
        # Otherwise use _id converted to string (for properties from /properties)
        if 'id' not in p or not p['id']:
            p['id'] = str(p['_id'])
        # Remove _id to avoid serialization issues
        del p['_id']
        results.append(p)
    return results

# Admin Host Management
@api_router.get("/admin/hosts")
async def get_admin_hosts(current_user: User = Depends(get_current_user)):
    require_perm(current_user, "host_management")
    
    hosts = await db.users.find({"role": "host"}).to_list(100)
    
    results = []
    for host in hosts:
        # Count properties for each host
        property_count = await db.properties.count_documents({"host_id": str(host['_id'])})
        
        # Calculate total earnings (mock)
        host_bookings = await db.bookings.find({"host_id": str(host['_id'])}).to_list(100)
        total_earnings = sum([b.get('total_price', 0) * 0.85 for b in host_bookings])
        
        host['id'] = str(host['_id'])
        host_data = User(**host).model_dump()
        host_data['propertyCount'] = property_count
        host_data['totalEarnings'] = total_earnings
        results.append(host_data)
    
    return results

@api_router.post("/admin/hosts/{host_id}/toggle-status")
async def toggle_host_status(host_id: str, current_user: User = Depends(get_current_user)):
    require_perm(current_user, "host_management")
    
    host = await db.users.find_one({"_id": oid(host_id)})
    if not host:
        raise HTTPException(status_code=404, detail="Host not found")
    
    new_status = not host.get('is_active', True)
    await db.users.update_one(
        {"_id": oid(host_id)},
        {"$set": {"is_active": new_status}}
    )
    
    return {"message": "Host status updated", "is_active": new_status}

# Admin Guest Management
@api_router.get("/admin/guests")
async def get_admin_guests(current_user: User = Depends(get_current_user)):
    require_perm(current_user, "guest_management")
    
    guests = await db.users.find({"role": "guest"}).to_list(100)
    
    results = []
    for guest in guests:
        # Count bookings for each guest
        booking_count = await db.bookings.count_documents({"guest_id": str(guest['_id'])})
        
        # Calculate total spent
        guest_bookings = await db.bookings.find({"guest_id": str(guest['_id'])}).to_list(100)
        total_spent = sum([b.get('total_price', 0) for b in guest_bookings])
        
        guest['id'] = str(guest['_id'])
        guest_data = User(**guest).model_dump()
        guest_data['bookingCount'] = booking_count
        guest_data['totalSpent'] = total_spent
        results.append(guest_data)
    
    return results

@api_router.post("/admin/guests/{guest_id}/toggle-status")
async def toggle_guest_status(guest_id: str, current_user: User = Depends(get_current_user)):
    require_perm(current_user, "guest_management")
    
    guest = await db.users.find_one({"_id": oid(guest_id)})
    if not guest:
        raise HTTPException(status_code=404, detail="Guest not found")
    
    new_status = not guest.get('is_active', True)
    await db.users.update_one(
        {"_id": oid(guest_id)},
        {"$set": {"is_active": new_status}}
    )
    
    return {"message": "Guest status updated", "is_active": new_status}

# Admin Bookings Management
@api_router.get("/admin/bookings")
async def get_admin_bookings(current_user: User = Depends(get_current_user)):
    require_perm(current_user, "bookings")
    
    # Sort by check_in date ascending
    bookings = await db.bookings.find({}).sort("check_in", 1).to_list(100)
    
    results = []
    for booking in bookings:
        # Get property details - try both id formats
        property_data = None
        try:
            property_data = await db.properties.find_one({"$or": [{"id": booking.get('property_id')}, {"_id": oid(booking['property_id'])}]})
        except:
            pass
        
        # Get guest details - try both id formats
        guest_data = None
        try:
            guest_data = await db.users.find_one({"$or": [{"id": booking.get('guest_id')}, {"_id": oid(booking['guest_id'])}]})
        except:
            pass
        
        booking['id'] = str(booking['_id'])
        booking_dict = Booking(**booking).model_dump()
        booking_dict['property_name'] = property_data.get('title', 'Unknown') if property_data else 'Unknown'
        booking_dict['location'] = property_data.get('location', 'Unknown') if property_data else 'Unknown'
        booking_dict['property_image'] = property_data.get('images', [])[0] if property_data and property_data.get('images') else 'https://images.unsplash.com/photo-1564013799919-ab600027ffc6?w=400'
        booking_dict['guest_name'] = guest_data.get('name', 'Unknown') if guest_data else 'Unknown'
        booking_dict['guest_email'] = guest_data.get('email', 'Unknown') if guest_data else 'Unknown'
        results.append(booking_dict)
    
    return results

# Admin Payouts Management
# Admin payouts, stats, refunds and host stats live in features.py
# Host Properties Management
@api_router.get("/host/properties")
async def get_host_properties(current_user: User = Depends(get_current_user)):
    if current_user.role not in ["host", "super_admin"]:
        raise HTTPException(status_code=403, detail="Host access required")
    
    properties = await db.properties.find({"host_id": str(current_user.id)}).to_list(100)
    results = []
    for p in properties:
        # Use existing id if present, otherwise use _id
        if 'id' not in p or not p.get('id'):
            p['id'] = str(p['_id'])
        if '_id' in p:
            del p['_id']
        results.append(p)
    return results

@api_router.post("/host/properties")
async def create_host_property(property_data: PropertyCreate, current_user: User = Depends(get_current_user)):
    if current_user.role not in ["host", "super_admin"]:
        raise HTTPException(status_code=403, detail="Host access required")
    
    from datetime import datetime, timezone
    
    property_dict = property_data.model_dump()
    if property_dict.get('ai_pricing'):
        from ai_pricing import _check_bounds
        _check_bounds(property_dict.get('price_per_night') or 0, property_dict.get('ai_min_price'), property_dict.get('ai_max_price'))
    property_dict['host_id'] = str(current_user.id)
    property_dict['is_approved'] = False  # Requires admin approval
    property_dict['created_at'] = datetime.now(timezone.utc).isoformat()
    property_id = str(uuid.uuid4())
    property_dict['id'] = property_id
    
    await db.properties.insert_one(property_dict)
    
    return {"message": "Property added successfully. Pending admin approval.", "id": property_id}

@api_router.put("/host/properties/{property_id}")
async def update_host_property(property_id: str, property_data: PropertyCreate, current_user: User = Depends(get_current_user)):
    if current_user.role not in ["host", "super_admin"]:
        raise HTTPException(status_code=403, detail="Host access required")
    
    # Check if property belongs to the host
    existing_property = await db.properties.find_one(prop_query(property_id))
    if not existing_property:
        raise HTTPException(status_code=404, detail="Property not found")
    
    if existing_property['host_id'] != str(current_user.id) and current_user.role != "super_admin":
        raise HTTPException(status_code=403, detail="You can only edit your own properties")
    
    from datetime import datetime, timezone
    
    # Only overwrite the fields the client actually sent, so editing one part
    # of a listing does not reset the others (NOC, house rules, safety...)
    property_dict = property_data.model_dump(exclude_unset=True)
    if property_dict.get('ai_pricing'):
        from ai_pricing import _check_bounds
        _check_bounds(property_dict.get('price_per_night') or existing_property.get('price_per_night') or 0,
                      property_dict.get('ai_min_price'), property_dict.get('ai_max_price'))
    property_dict['updated_at'] = datetime.now(timezone.utc).isoformat()
    
    # Keep the original approval status and host_id
    property_dict['is_approved'] = existing_property.get('is_approved', False)
    property_dict['host_id'] = existing_property['host_id']
    property_dict['created_at'] = existing_property.get('created_at')
    
    result = await db.properties.update_one(
        prop_query(property_id),
        {"$set": property_dict}
    )
    
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Property not found")
    
    return {"message": "Property updated successfully", "id": property_id}

# ==================== CHAT SYSTEM ====================

class MessageCreate(BaseModel):
    content: str
    receiver_id: str
    booking_id: Optional[str] = None

class DisputeCreate(BaseModel):
    booking_id: str
    title: str
    description: str
    dispute_type: str = "refund"  # refund, damage, cancellation, other

# Get all conversations for current user
@api_router.get("/chat/conversations")
async def get_conversations(current_user: User = Depends(get_current_user)):
    # Find all unique conversations involving this user
    messages = await db.messages.find({
        "$or": [
            {"sender_id": str(current_user.id)},
            {"receiver_id": str(current_user.id)}
        ]
    }).sort("created_at", -1).to_list(1000)
    
    # Group by conversation partner
    conversations = {}
    for msg in messages:
        partner_id = msg['receiver_id'] if msg['sender_id'] == str(current_user.id) else msg['sender_id']
        if partner_id not in conversations:
            # Get partner info - try both ObjectId and string formats
            partner = None
            try:
                partner = await db.users.find_one({"_id": oid(partner_id)})
            except:
                pass
            if not partner:
                partner = await db.users.find_one({"id": partner_id})
            
            partner_name = partner.get('name', 'Unknown') if partner else 'Unknown'
            partner_role = partner.get('role', 'guest') if partner else 'guest'
            
            conversations[partner_id] = {
                "partner_id": partner_id,
                "partner_name": partner_name,
                "partner_role": partner_role,
                "last_message": msg['content'],
                "last_message_time": msg['created_at'],
                "unread_count": 0,
                "booking_id": msg.get('booking_id')
            }
            
            # Count unread messages
            unread = await db.messages.count_documents({
                "sender_id": partner_id,
                "receiver_id": str(current_user.id),
                "is_read": False
            })
            conversations[partner_id]["unread_count"] = unread
    
    return list(conversations.values())

# Get messages in a conversation
@api_router.get("/chat/messages/{partner_id}")
async def get_messages(partner_id: str, current_user: User = Depends(get_current_user)):
    messages = await db.messages.find({
        "$or": [
            {"sender_id": str(current_user.id), "receiver_id": partner_id},
            {"sender_id": partner_id, "receiver_id": str(current_user.id)}
        ]
    }).sort("created_at", 1).to_list(500)
    
    # Mark messages as read
    await db.messages.update_many(
        {"sender_id": partner_id, "receiver_id": str(current_user.id), "is_read": False},
        {"$set": {"is_read": True}}
    )
    
    result = []
    for msg in messages:
        msg['id'] = str(msg['_id'])
        del msg['_id']
        result.append(msg)
    
    return result

# Send a message
@api_router.post("/chat/messages")
async def send_message(message: MessageCreate, current_user: User = Depends(get_current_user)):
    from datetime import datetime, timezone
    from safety import blocked_between
    if await blocked_between(str(current_user.id), message.receiver_id):
        raise HTTPException(status_code=403, detail="You can't message this person because one of you has blocked the other.")
    
    msg_doc = {
        "id": str(uuid.uuid4()),
        "sender_id": str(current_user.id),
        "sender_name": current_user.name,
        "receiver_id": message.receiver_id,
        "content": message.content,
        "booking_id": message.booking_id,
        "is_read": False,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.messages.insert_one(msg_doc)
    
    return {"message": "Message sent", "id": msg_doc["id"]}

# ==================== DISPUTES SYSTEM ====================

# Create a dispute
@api_router.post("/disputes")
async def create_dispute(dispute: DisputeCreate, current_user: User = Depends(get_current_user)):
    from datetime import datetime, timezone
    
    # Get booking details - try both id and _id fields
    booking = await db.bookings.find_one({"id": dispute.booking_id})
    if not booking:
        try:
            booking = await db.bookings.find_one({"_id": oid(dispute.booking_id)})
        except:
            pass
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")
    
    dispute_doc = {
        "id": str(uuid.uuid4()),
        "booking_id": dispute.booking_id,
        "title": dispute.title,
        "description": dispute.description,
        "dispute_type": dispute.dispute_type,
        "raised_by": str(current_user.id),
        "raised_by_name": current_user.name,
        "raised_by_role": current_user.role,
        "guest_id": booking.get('guest_id'),
        "host_id": booking.get('host_id'),
        "property_id": booking.get('property_id'),
        "status": "open",  # open, in_progress, resolved, closed
        "resolution": None,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "updated_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.disputes.insert_one(dispute_doc)
    
    return {"message": "Dispute created", "id": dispute_doc["id"]}

# Get user's disputes
@api_router.get("/disputes")
async def get_user_disputes(current_user: User = Depends(get_current_user)):
    query = {}
    if current_user.role == "guest":
        query["guest_id"] = str(current_user.id)
    elif current_user.role == "host":
        query["host_id"] = str(current_user.id)
    # super_admin sees all
    
    disputes = await db.disputes.find(query, {"_id": 0}).sort("created_at", -1).to_list(100)
    
    # Enrich with booking/property info
    for dispute in disputes:
        booking = await db.bookings.find_one({"id": dispute.get('booking_id')})
        if booking:
            dispute['booking'] = booking
            prop = await db.properties.find_one({"id": booking.get('property_id')})
            if prop:
                dispute['property_name'] = prop.get('title', 'Unknown')
    
    return disputes

# Admin: Get all disputes
@api_router.get("/admin/disputes")
async def get_all_disputes(status: str = None, current_user: User = Depends(get_current_user)):
    require_perm(current_user, "disputes")
    
    query = {}
    if status:
        query["status"] = status
    
    disputes = await db.disputes.find(query, {"_id": 0}).sort("created_at", -1).to_list(100)
    
    # Enrich with details
    for dispute in disputes:
        # Get property name
        if dispute.get('property_id'):
            prop = await db.properties.find_one({"id": dispute.get('property_id')})
            if prop:
                dispute['property_name'] = prop.get('title', 'Unknown')
        
        # Get guest name
        if dispute.get('guest_id'):
            guest = await db.users.find_one({"_id": oid(dispute['guest_id'])})
            if not guest:
                guest = await db.users.find_one({"id": dispute['guest_id']})
            if guest:
                dispute['guest_name'] = guest.get('name', 'Unknown')
        
        # Get host name
        if dispute.get('host_id'):
            host = await db.users.find_one({"_id": oid(dispute['host_id'])})
            if not host:
                host = await db.users.find_one({"id": dispute['host_id']})
            if host:
                dispute['host_name'] = host.get('name', 'Unknown')
    
    return disputes

# Admin: Update dispute status
@api_router.put("/admin/disputes/{dispute_id}")
async def update_dispute(dispute_id: str, status: str, resolution: str = None, current_user: User = Depends(get_current_user)):
    require_perm(current_user, "disputes")
    
    from datetime import datetime, timezone
    
    update_data = {
        "status": status,
        "updated_at": datetime.now(timezone.utc).isoformat()
    }
    if resolution:
        update_data["resolution"] = resolution
    
    result = await db.disputes.update_one(
        {"id": dispute_id},
        {"$set": update_data}
    )
    
    if result.modified_count == 0:
        raise HTTPException(status_code=404, detail="Dispute not found")
    
    return {"message": f"Dispute {status}"}

# ==================== SUB-ADMIN MANAGEMENT ====================

class SubAdminCreate(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    permissions: List[str]


class SubAdminUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=80)
    permissions: Optional[List[str]] = None
    is_active: Optional[bool] = None
    password: Optional[str] = Field(default=None, min_length=8, max_length=128)  # empty = keep


def _clean_perms(perms: List[str]) -> List[str]:
    bad = [p for p in perms if p not in ADMIN_PERMISSIONS]
    if bad:
        raise HTTPException(status_code=400, detail=f"Unknown permission: {', '.join(bad)}")
    out = list(dict.fromkeys(perms))
    if not out:
        raise HTTPException(status_code=400, detail="Pick at least one permission")
    return out


def _require_super_admin(user):
    if user.role != "super_admin":
        raise HTTPException(status_code=403, detail="Super Admin access required")


def _sub_admin_query(admin_id: str) -> dict:
    return {"role": "admin", "$or": [{"id": admin_id}, {"_id": oid(admin_id)}]}


@api_router.get("/admin/permissions")
async def admin_permissions(current_user: User = Depends(get_current_user)):
    """The sections a sub-admin can be given, and what the signed-in admin has."""
    if current_user.role not in ("super_admin", "admin"):
        raise HTTPException(status_code=403, detail="Admin access required")
    mine = list(ADMIN_PERMISSIONS) if current_user.role == "super_admin" else [p for p in (current_user.permissions or []) if p in ADMIN_PERMISSIONS]
    return {"available": [{"id": k, "label": v} for k, v in ADMIN_PERMISSIONS.items()],
            "mine": mine, "is_super_admin": current_user.role == "super_admin"}


@api_router.get("/admin/sub-admins")
async def get_sub_admins(current_user: User = Depends(get_current_user)):
    _require_super_admin(current_user)
    out = []
    async for u in db.users.find({"role": "admin"}, {"password": 0}).sort("created_at", -1):
        u["id"] = u.get("id") or str(u["_id"])
        u.pop("_id", None)
        u["permissions"] = [p for p in (u.get("permissions") or []) if p in ADMIN_PERMISSIONS]
        u["is_active"] = u.get("is_active", True) is not False
        out.append(u)
    return out


@api_router.post("/admin/sub-admins")
async def create_sub_admin(admin_data: SubAdminCreate, current_user: User = Depends(get_current_user)):
    _require_super_admin(current_user)
    email = admin_data.email.strip().lower()
    if await db.users.find_one({"email": email}):
        raise HTTPException(status_code=400, detail="Email already registered")
    sub_admin = {
        "id": str(uuid.uuid4()),
        "name": admin_data.name.strip(),
        "email": email,
        "password": pwd_context.hash(admin_data.password),
        "role": "admin",
        "permissions": _clean_perms(admin_data.permissions),
        "is_active": True,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "created_by": str(current_user.id),
    }
    await db.users.insert_one(sub_admin)
    return {"message": "Sub-admin created successfully", "id": sub_admin["id"]}


@api_router.put("/admin/sub-admins/{admin_id}")
async def update_sub_admin(admin_id: str, data: SubAdminUpdate, current_user: User = Depends(get_current_user)):
    _require_super_admin(current_user)
    upd: dict = {"updated_at": datetime.now(timezone.utc).isoformat()}
    if data.name is not None:
        upd["name"] = data.name.strip()
    if data.permissions is not None:
        upd["permissions"] = _clean_perms(data.permissions)
    if data.is_active is not None:
        upd["is_active"] = data.is_active
    if data.password:
        upd["password"] = pwd_context.hash(data.password)
    r = await db.users.update_one(_sub_admin_query(admin_id), {"$set": upd})
    if r.matched_count == 0:
        raise HTTPException(status_code=404, detail="Sub-admin not found")
    return {"message": "Sub-admin updated"}


@api_router.delete("/admin/sub-admins/{admin_id}")
async def delete_sub_admin(admin_id: str, current_user: User = Depends(get_current_user)):
    _require_super_admin(current_user)
    result = await db.users.delete_one(_sub_admin_query(admin_id))
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Sub-admin not found")
    return {"message": "Sub-admin deleted"}

# ==================== REPORTS & ANALYTICS ====================

@api_router.get("/admin/reports/overview")
async def get_reports_overview(current_user: User = Depends(get_current_user)):
    require_perm(current_user, "reports")
    
    from datetime import datetime, timezone, timedelta
    
    # Get counts
    total_users = await db.users.count_documents({})
    total_hosts = await db.users.count_documents({"role": "host"})
    total_guests = await db.users.count_documents({"role": "guest"})
    total_properties = await db.properties.count_documents({})
    approved_properties = await db.properties.count_documents({"is_approved": True})
    pending_properties = await db.properties.count_documents({"is_approved": False})
    total_bookings = await db.bookings.count_documents({})
    
    # Calculate revenue
    bookings = await db.bookings.find({"status": {"$in": ["confirmed", "completed"]}}).to_list(1000)
    total_revenue = sum(b.get('total_price', 0) for b in bookings)
    
    # Monthly data (mock for now - can be enhanced with actual date queries)
    monthly_revenue = [
        {"month": "Jan", "revenue": 125000},
        {"month": "Feb", "revenue": 145000},
        {"month": "Mar", "revenue": 165000},
        {"month": "Apr", "revenue": 155000},
        {"month": "May", "revenue": 185000},
        {"month": "Jun", "revenue": 210000},
    ]
    
    monthly_bookings = [
        {"month": "Jan", "bookings": 45},
        {"month": "Feb", "bookings": 52},
        {"month": "Mar", "bookings": 61},
        {"month": "Apr", "bookings": 55},
        {"month": "May", "bookings": 72},
        {"month": "Jun", "bookings": 85},
    ]
    
    property_types = await db.properties.aggregate([
        {"$group": {"_id": "$property_type", "count": {"$sum": 1}}}
    ]).to_list(20)
    
    property_type_data = [{"type": p['_id'] or 'Other', "count": p['count']} for p in property_types]
    
    top_locations = await db.properties.aggregate([
        {"$group": {"_id": "$location", "count": {"$sum": 1}}},
        {"$sort": {"count": -1}},
        {"$limit": 5}
    ]).to_list(5)
    
    location_data = [{"location": l['_id'] or 'Unknown', "count": l['count']} for l in top_locations]
    
    return {
        "total_users": total_users,
        "total_hosts": total_hosts,
        "total_guests": total_guests,
        "total_properties": total_properties,
        "approved_properties": approved_properties,
        "pending_properties": pending_properties,
        "total_bookings": total_bookings,
        "total_revenue": total_revenue,
        "monthly_revenue": monthly_revenue,
        "monthly_bookings": monthly_bookings,
        "property_types": property_type_data,
        "top_locations": location_data
    }

# ==================== OTA SYNC (Channel Manager) ====================

class OTAConnection(BaseModel):
    platform: str  # airbnb, goibibo, makemytrip
    connection_type: str  # ical, api
    ical_url: Optional[str] = None
    api_key: Optional[str] = None
    property_id: str

@api_router.get("/host/ota-connections")
async def get_ota_connections(current_user: User = Depends(get_current_user)):
    if current_user.role not in ["host", "super_admin"]:
        raise HTTPException(status_code=403, detail="Host access required")
    
    connections = await db.ota_connections.find(
        {"host_id": str(current_user.id)}, 
        {"_id": 0}
    ).to_list(100)
    
    return connections

@api_router.post("/host/ota-connections")
async def create_ota_connection(connection: OTAConnection, current_user: User = Depends(get_current_user)):
    if current_user.role not in ["host", "super_admin"]:
        raise HTTPException(status_code=403, detail="Host access required")
    
    from datetime import datetime, timezone
    
    conn_doc = {
        "id": str(uuid.uuid4()),
        "host_id": str(current_user.id),
        "property_id": connection.property_id,
        "platform": connection.platform,
        "connection_type": connection.connection_type,
        "ical_url": connection.ical_url,
        "api_key": connection.api_key,
        "status": "active",
        "last_sync": None,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.ota_connections.insert_one(conn_doc)
    
    return {"message": "OTA connection created", "id": conn_doc["id"]}

@api_router.post("/host/ota-connections/{connection_id}/sync")
async def sync_ota_connection(connection_id: str, current_user: User = Depends(get_current_user)):
    if current_user.role not in ["host", "super_admin"]:
        raise HTTPException(status_code=403, detail="Host access required")
    
    from datetime import datetime, timezone
    import httpx
    from icalendar import Calendar
    
    # Find the connection
    connection = await db.ota_connections.find_one(
        {"id": connection_id, "host_id": str(current_user.id)}
    )
    
    if not connection:
        raise HTTPException(status_code=404, detail="Connection not found")
    
    events_imported = 0
    errors = []
    
    # If there's an iCal URL, fetch and parse it
    if connection.get('ical_url'):
        try:
            async with httpx.AsyncClient() as client:
                response = await client.get(connection['ical_url'], timeout=30.0)
                response.raise_for_status()
                
                cal = Calendar.from_ical(response.text)
                
                for component in cal.walk():
                    if component.name == "VEVENT":
                        start_dt = component.get('dtstart')
                        end_dt = component.get('dtend')
                        
                        if start_dt and end_dt:
                            # Create blocked date record
                            blocked_date = {
                                "id": str(uuid.uuid4()),
                                "property_id": connection['property_id'],
                                "host_id": str(current_user.id),
                                "source": connection['platform'],
                                "source_uid": str(component.get('uid', '')),
                                "start_date": start_dt.dt.isoformat() if hasattr(start_dt.dt, 'isoformat') else str(start_dt.dt),
                                "end_date": end_dt.dt.isoformat() if hasattr(end_dt.dt, 'isoformat') else str(end_dt.dt),
                                "summary": str(component.get('summary', 'Blocked')),
                                "synced_at": datetime.now(timezone.utc).isoformat()
                            }
                            
                            # Upsert based on source_uid to avoid duplicates
                            await db.blocked_dates.update_one(
                                {
                                    "source_uid": blocked_date['source_uid'], 
                                    "property_id": connection['property_id']
                                },
                                {"$set": blocked_date},
                                upsert=True
                            )
                            events_imported += 1
                            
        except httpx.HTTPError as e:
            errors.append(f"HTTP error fetching calendar: {str(e)}")
        except Exception as e:
            errors.append(f"Error parsing calendar: {str(e)}")
    
    # Update last sync time
    status = "active" if not errors else "error"
    await db.ota_connections.update_one(
        {"id": connection_id},
        {"$set": {
            "last_sync": datetime.now(timezone.utc).isoformat(),
            "status": status,
            "events_imported": events_imported,
            "sync_errors": errors
        }}
    )
    
    return {
        "message": f"Sync completed - {events_imported} events imported",
        "events_imported": events_imported,
        "errors": errors
    }

@api_router.delete("/host/ota-connections/{connection_id}")
async def delete_ota_connection(connection_id: str, current_user: User = Depends(get_current_user)):
    if current_user.role not in ["host", "super_admin"]:
        raise HTTPException(status_code=403, detail="Host access required")
    
    result = await db.ota_connections.delete_one(
        {"id": connection_id, "host_id": str(current_user.id)}
    )
    
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Connection not found")
    
    return {"message": "Connection deleted"}

@api_router.get("/host/blocked-dates/{property_id}")
async def get_blocked_dates(property_id: str, current_user: User = Depends(get_current_user)):
    """Get all blocked dates from OTA sync for a property"""
    if current_user.role not in ["host", "super_admin"]:
        raise HTTPException(status_code=403, detail="Host access required")
    
    blocked = await db.blocked_dates.find(
        {"property_id": property_id, "host_id": str(current_user.id)},
        {"_id": 0}
    ).to_list(1000)
    
    return blocked

@api_router.get("/properties/{property_id}/availability")
async def get_property_availability(property_id: str, days: int = 400):
    """Nights a guest cannot book (booked, held for payment, blocked by the host or another site).
    Same rules as the booking check. No guest names or sources are shown."""
    prop = await db.properties.find_one(prop_query(property_id))
    if not prop:
        raise HTTPException(status_code=404, detail="Property not found")
    pid = str(prop["_id"])
    hold_from = datetime.now(timezone.utc) - timedelta(minutes=30)
    ranges = []
    async for b in db.bookings.find({"property_id": pid, "status": {"$in": ["pending", "confirmed"]}}):
        if b.get("payment_status") == "unpaid" and b.get("status") == "pending":
            created = _to_utc(b.get("created_at"))
            if not (created and created > hold_from):
                continue
        ranges.append((b.get("check_in"), b.get("check_out")))
    async for b in db.blocked_dates.find({"property_id": {"$in": [pid, property_id]}}):
        ranges.append((b.get("start_date"), b.get("end_date")))
    today = datetime.now(timezone.utc).date()
    last = today + timedelta(days=max(30, min(days, 730)))
    nights = set()
    for start, end in ranges:
        start, end = _to_utc(start), _to_utc(end)
        if not (start and end):
            continue
        d = max(start.date(), today)
        while d < end.date() and d <= last:
            nights.add(d.isoformat())
            d += timedelta(days=1)
    custom = await price_overrides(prop, today, last)
    from ai_pricing import ai_prices, is_on as ai_is_on
    if ai_is_on(prop):
        # GoBnB AI Pricing: every night has its own price (host's own date prices still win)
        smart = await ai_prices(prop, today, min(last, today + timedelta(days=400)) + timedelta(days=1))
        custom = {**{k: v["price"] for k, v in smart.items()}, **custom}
        return {"unavailable": sorted(nights), "today": today.isoformat(), "prices": custom, "ai_pricing": True,
                "weekend_price": None, "price": custom.get(today.isoformat(), prop.get("price_per_night")),
                "weekly_discount": prop.get("weekly_discount") or 0, "monthly_discount": prop.get("monthly_discount") or 0}
    return {"unavailable": sorted(nights), "today": today.isoformat(), "prices": custom,
            "weekend_price": prop.get("weekend_price") or None, "price": prop.get("price_per_night"),
            "weekly_discount": prop.get("weekly_discount") or 0, "monthly_discount": prop.get("monthly_discount") or 0}

# --- WebSocket Chat Endpoint ---
@app.websocket("/ws/chat/{token}")
async def websocket_chat(websocket: WebSocket, token: str):
    """WebSocket endpoint for real-time chat"""
    try:
        # Verify token and get user
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        email = payload.get("sub")
        ws_user = await db.users.find_one({"email": email}) if email else None
        if not ws_user or ws_user.get("is_active") is False:
            await websocket.close(code=4001)
            return
        user_id = str(ws_user["_id"])
        
        # Connect user
        await ws_manager.connect(websocket, user_id)
        
        try:
            while True:
                # Receive message from client
                data = await websocket.receive_json()
                
                if data.get("type") == "message":
                    conversation = await db.conversations.find_one({"id": data.get("conversation_id")})
                    content = (data.get("content") or "").strip()
                    if not conversation or user_id not in (conversation.get("host_id"), conversation.get("guest_id")) or not content:
                        continue
                    from safety import blocked_between
                    _other = conversation.get("guest_id") if user_id == conversation.get("host_id") else conversation.get("host_id")
                    if await blocked_between(user_id, str(_other)):
                        await websocket.send_json({"type": "error", "detail": "You can't message this person because one of you has blocked the other."})
                        continue
                    # Save message to database
                    message_doc = {
                        "id": str(uuid.uuid4()),
                        "conversation_id": data.get("conversation_id"),
                        "sender_id": user_id,
                        "sender_name": ws_user.get("name", "User"),
                        "sender_role": "host" if user_id == conversation.get("host_id") else "guest",
                        "content": content,
                        "created_at": datetime.now(timezone.utc).isoformat(),
                        "is_read": False
                    }
                    
                    await db.messages.insert_one(message_doc)
                    message_doc.pop("_id", None)
                    
                    # Get conversation to find recipient
                    conversation = await db.conversations.find_one(
                        {"id": data.get("conversation_id")}
                    )
                    
                    if conversation:
                        # Send to all participants in the conversation
                        participants = [conversation.get("host_id"), conversation.get("guest_id")]
                        
                        # Get sender info
                        sender = await db.users.find_one({"_id": oid(user_id)})
                        message_doc["sender_name"] = sender.get("name", "User") if sender else "User"
                        
                        await ws_manager.broadcast_to_conversation(
                            {"type": "new_message", "message": message_doc},
                            participants
                        )
                        
                        # Update conversation last_message
                        await db.conversations.update_one(
                            {"id": data.get("conversation_id")},
                            {"$set": {
                                "last_message": content[:100],
                                "last_message_time": datetime.now(timezone.utc).isoformat()
                            }}
                        )
                
                elif data.get("type") == "typing":
                    # Broadcast typing indicator
                    conversation = await db.conversations.find_one(
                        {"id": data.get("conversation_id")}
                    )
                    if conversation:
                        participants = [conversation.get("host_id"), conversation.get("guest_id")]
                        await ws_manager.broadcast_to_conversation(
                            {"type": "typing", "user_id": user_id, "conversation_id": data.get("conversation_id")},
                            [p for p in participants if p != user_id]
                        )
                
                elif data.get("type") == "read":
                    # Mark messages as read
                    await db.messages.update_many(
                        {
                            "conversation_id": data.get("conversation_id"),
                            "sender_id": {"$ne": user_id},
                            "is_read": False
                        },
                        {"$set": {"is_read": True}}
                    )
                    
        except WebSocketDisconnect:
            ws_manager.disconnect(websocket, user_id)
            
    except jwt.ExpiredSignatureError:
        await websocket.close(code=4002)
    except jwt.InvalidTokenError:
        await websocket.close(code=4003)
    except Exception as e:
        logger.error(f"WebSocket error: {e}")
        await websocket.close(code=4000)

from features import router as features_router  # noqa: E402
app.include_router(features_router)
from otp_login import router as otp_router  # noqa: E402
app.include_router(otp_router)
from host_tools import router as host_tools_router, start_host_jobs  # noqa: E402
app.include_router(host_tools_router)
from engagement import router as engagement_router, start_engagement_jobs  # noqa: E402
app.include_router(engagement_router)
from mailer import router as mailer_router  # noqa: E402
app.include_router(mailer_router)
from host_calendar import build_router as _calendar_router, nightly_prices, price_overrides, stay_discount_percent  # noqa: E402
app.include_router(_calendar_router(get_current_user, prop_query))
from demo_listings import build_router as _demo_router, seed_demo_once  # noqa: E402
app.include_router(_demo_router(get_current_user, lambda: db))
from growth import router as growth_router  # noqa: E402
app.include_router(growth_router)
from discovery import router as discovery_router  # noqa: E402
app.include_router(discovery_router)
from auto_payouts import router as auto_payouts_router  # noqa: E402
app.include_router(auto_payouts_router)
from brand import router as brand_router, warm_logo_copy  # noqa: E402
app.include_router(brand_router)
from auto_payouts import start_payout_jobs  # noqa: E402
from safety import router as safety_router  # noqa: E402
app.include_router(safety_router)
from perks import router as perks_router, seed_coupons_once  # noqa: E402
app.include_router(perks_router)
from explore import router as explore_router  # noqa: E402
app.include_router(explore_router)
from geo import router as geo_router  # noqa: E402
app.include_router(geo_router)
from messaging import router as messaging_router  # noqa: E402
app.include_router(messaging_router)
from stay_extras import router as stay_extras_router, start_extra_jobs  # noqa: E402
app.include_router(stay_extras_router)
from booking_changes import router as booking_changes_router  # noqa: E402
app.include_router(booking_changes_router)
from trip_assistant import router as trip_assistant_router  # noqa: E402
app.include_router(trip_assistant_router)
from push import router as push_router  # noqa: E402
app.include_router(push_router)
from trip_extras import router as trip_extras_router, start_trip_jobs  # noqa: E402
app.include_router(trip_extras_router)
from ai_pricing import router as ai_pricing_router  # noqa: E402
app.include_router(ai_pricing_router)


@app.on_event("startup")
async def _brand_and_payout_jobs():
    asyncio.create_task(warm_logo_copy())
    await start_payout_jobs()
    try:
        await seed_coupons_once()  # launch offers (Admin > Offers & rewards can change them)
    except Exception as e:
        logger.warning(f"coupons seed: {e}")
app.include_router(api_router)

async def _complete_finished_stays_loop():
    """Every hour: confirmed bookings whose check-out has passed become 'completed'."""
    while True:
        try:
            now = datetime.now(timezone.utc)
            async for b in db.bookings.find({"status": "confirmed"}, {"check_out": 1}):
                co = _to_utc(b.get("check_out"))
                if co and co < now:
                    await db.bookings.update_one({"_id": b["_id"]}, {"$set": {"status": "completed"}})
        except Exception as e:
            logger.warning(f"complete-stays job failed: {e}")
        await asyncio.sleep(3600)

@app.on_event("startup")
async def start_background_jobs():
    asyncio.create_task(_complete_finished_stays_loop())
    await start_host_jobs()
    await start_engagement_jobs()
    # GoBnB promise: 0% host commission. Move an old saved 15% default to 0 once.
    try:
        row = await db.settings.find_one({"_id": "payments"}) or {}
        if not row.get("zero_commission_applied"):
            await db.settings.update_one({"_id": "payments"}, {"$set": {"host_commission_percent": 0, "zero_commission_applied": True}}, upsert=True)
    except Exception as e:
        logger.warning(f"commission migration: {e}")
    # Sample listings so a new site is not empty (removable in Admin > System Settings).
    try:
        await seed_demo_once(db)
    except Exception as e:
        logger.warning(f"demo listings: {e}")
    await start_extra_jobs()  # after the sample listings exist (they get stay tags once)
    start_trip_jobs()
    try:
        from demo_listings import seed_demo_reviews_once
        await seed_demo_reviews_once(db)
    except Exception as e:
        logger.warning(f"demo reviews: {e}")

@app.on_event("startup")
async def create_indexes():
    """Indexes for the most common lookups. Safe to run on every start."""
    try:
        await db.users.create_index("email")
        await db.properties.create_index("host_id")
        await db.properties.create_index("is_approved")
        await db.properties.create_index("id")
        await db.bookings.create_index("property_id")
        await db.bookings.create_index("guest_id")
        await db.bookings.create_index("host_id")
        await db.messages.create_index("conversation_id")
        await db.conversations.create_index("id")
        await db.notifications.create_index([("user_id", 1), ("created_at", -1)])
        await db.reviews.create_index("property_id")
        await db.reviews.create_index("booking_id")
        await db.wishlists.create_index([("user_id", 1), ("property_id", 1)], unique=True)
        await db.password_resets.create_index("token_hash")
    except Exception as e:
        logger.warning(f"Could not create indexes: {e}")

@app.on_event("startup")
async def bootstrap_admin():
    """On a fresh database, create the first super admin from ADMIN_EMAIL / ADMIN_PASSWORD.
    Does nothing once any super admin exists, so changing the env later has no effect."""
    email = os.environ.get("ADMIN_EMAIL", "").strip().lower()
    password = os.environ.get("ADMIN_PASSWORD", "")
    if not email or len(password) < 8:
        return
    try:
        if await db.users.find_one({"role": "super_admin"}):
            return
        await db.users.insert_one({
            "email": email, "name": os.environ.get("ADMIN_NAME", "Super Admin"),
            "password": get_password_hash(password), "role": "super_admin",
            "is_active": True, "created_at": datetime.now(timezone.utc)})
        logger.info(f"Created first super admin {email}")
    except Exception as e:
        logger.warning(f"Could not create admin: {e}")

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
