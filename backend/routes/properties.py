"""
Properties Routes - Property CRUD operations
"""
from fastapi import APIRouter, HTTPException, Depends
from typing import List, Optional
from bson import ObjectId
from datetime import datetime, timezone

router = APIRouter(prefix="/properties", tags=["Properties"])

def get_db():
    from server import db
    return db

def get_current_user():
    from server import get_current_user as _get_current_user
    return _get_current_user

def get_models():
    from server import Property, PropertyCreate, User
    return Property, PropertyCreate, User

@router.get("")
async def get_properties(
    skip: int = 0, 
    limit: int = 20, 
    location: Optional[str] = None
):
    """Get all approved properties with optional filtering"""
    db = get_db()
    query = {"is_approved": True}
    if location:
        query["location"] = {"$regex": location, "$options": "i"}
        
    cursor = db.properties.find(query).skip(skip).limit(limit)
    properties = await cursor.to_list(length=limit)
    
    results = []
    for p in properties:
        p['id'] = str(p['_id'])
        del p['_id']
        results.append(p)
    return results

@router.get("/{property_id}")
async def get_property(property_id: str):
    """Get a single property by ID"""
    db = get_db()
    prop = None
    try:
        prop = await db.properties.find_one({"_id": ObjectId(property_id)})
    except:
        pass
    
    if not prop:
        prop = await db.properties.find_one({"id": property_id})
        
    if not prop:
        raise HTTPException(status_code=404, detail="Property not found")
    
    prop['id'] = str(prop.get('_id', prop.get('id', property_id)))
    if '_id' in prop:
        del prop['_id']
    return prop

@router.get("/{property_id}/availability")
async def get_property_availability(property_id: str):
    """Get availability for a property (blocked dates from bookings + OTA sync)"""
    db = get_db()
    blocked_dates = []
    
    # Get confirmed bookings
    bookings = await db.bookings.find(
        {"property_id": property_id, "status": {"$in": ["confirmed", "pending"]}},
        {"_id": 0, "check_in": 1, "check_out": 1, "status": 1}
    ).to_list(1000)
    
    for b in bookings:
        blocked_dates.append({
            "start_date": b.get("check_in"),
            "end_date": b.get("check_out"),
            "source": "booking",
            "status": b.get("status")
        })
    
    # Get OTA blocked dates
    ota_blocked = await db.blocked_dates.find(
        {"property_id": property_id},
        {"_id": 0}
    ).to_list(1000)
    
    for b in ota_blocked:
        blocked_dates.append({
            "start_date": b.get("start_date"),
            "end_date": b.get("end_date"),
            "source": b.get("source", "ota"),
            "summary": b.get("summary")
        })
    
    return blocked_dates
