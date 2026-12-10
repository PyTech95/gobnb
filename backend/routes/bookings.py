"""
Bookings Routes - Booking management
"""
from fastapi import APIRouter, HTTPException, Depends
from typing import List
from bson import ObjectId
from datetime import datetime, timezone
import uuid

router = APIRouter(prefix="/bookings", tags=["Bookings"])

def get_db():
    from server import db
    return db

@router.get("/my-trips")
async def get_my_bookings(current_user = Depends(lambda: __import__('server').get_current_user)):
    """Get all bookings for the current guest"""
    from server import get_current_user, db
    
    bookings = await db.bookings.find(
        {"guest_id": str(current_user.id)},
        {"_id": 0}
    ).sort("check_in", -1).to_list(100)
    
    # Enrich with property details
    for booking in bookings:
        prop = await db.properties.find_one({"id": booking.get("property_id")})
        if not prop:
            try:
                prop = await db.properties.find_one({"_id": ObjectId(booking.get("property_id"))})
            except:
                pass
        
        if prop:
            booking["property_name"] = prop.get("title", "Unknown Property")
            booking["property_image"] = prop.get("images", [None])[0] if prop.get("images") else None
            booking["property_location"] = prop.get("location", "")
    
    return bookings

@router.get("/host")
async def get_host_bookings(current_user = Depends(lambda: __import__('server').get_current_user)):
    """Get all bookings for host's properties"""
    from server import get_current_user, db
    
    if current_user.role not in ["host", "super_admin"]:
        raise HTTPException(status_code=403, detail="Host access required")
    
    bookings = await db.bookings.find(
        {"host_id": str(current_user.id)},
        {"_id": 0}
    ).sort("created_at", -1).to_list(100)
    
    # Enrich with property and guest details
    for booking in bookings:
        prop = await db.properties.find_one({"id": booking.get("property_id")})
        if not prop:
            try:
                prop = await db.properties.find_one({"_id": ObjectId(booking.get("property_id"))})
            except:
                pass
        
        if prop:
            booking["property_name"] = prop.get("title", "Unknown Property")
            booking["property_image"] = prop.get("images", [None])[0] if prop.get("images") else None
        
        guest = await db.users.find_one({"_id": ObjectId(booking.get("guest_id"))})
        if guest:
            booking["guest_name"] = guest.get("name", "Unknown Guest")
            booking["guest_email"] = guest.get("email", "")
    
    return bookings

@router.post("/{booking_id}/accept")
async def accept_booking(booking_id: str, current_user = Depends(lambda: __import__('server').get_current_user)):
    """Accept a pending booking"""
    from server import get_current_user, db
    
    if current_user.role not in ["host", "super_admin"]:
        raise HTTPException(status_code=403, detail="Host access required")
    
    # Find booking by id field (not _id)
    booking = await db.bookings.find_one({"id": booking_id})
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")
    
    if booking.get("host_id") != str(current_user.id) and current_user.role != "super_admin":
        raise HTTPException(status_code=403, detail="Not authorized")
    
    result = await db.bookings.update_one(
        {"id": booking_id},
        {"$set": {"status": "confirmed"}}
    )
    
    if result.modified_count == 0:
        raise HTTPException(status_code=400, detail="Failed to update booking")
    
    return {"message": "Booking accepted", "status": "confirmed"}

@router.post("/{booking_id}/reject")
async def reject_booking(booking_id: str, current_user = Depends(lambda: __import__('server').get_current_user)):
    """Reject/decline a booking"""
    from server import get_current_user, db
    
    if current_user.role not in ["host", "super_admin"]:
        raise HTTPException(status_code=403, detail="Host access required")
    
    booking = await db.bookings.find_one({"id": booking_id})
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")
    
    if booking.get("host_id") != str(current_user.id) and current_user.role != "super_admin":
        raise HTTPException(status_code=403, detail="Not authorized")
    
    result = await db.bookings.update_one(
        {"id": booking_id},
        {"$set": {"status": "rejected"}}
    )
    
    if result.modified_count == 0:
        raise HTTPException(status_code=400, detail="Failed to update booking")
    
    return {"message": "Booking rejected", "status": "rejected"}
