"""
Admin Routes - Super admin endpoints
"""
from fastapi import APIRouter, HTTPException, Depends
from typing import List, Optional
from bson import ObjectId
from datetime import datetime, timezone, timedelta
import uuid

router = APIRouter(prefix="/admin", tags=["Admin"])

def get_db():
    from server import db
    return db

def require_admin(current_user):
    if current_user.role != "super_admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    return current_user

@router.get("/stats")
async def get_admin_stats(current_user = Depends(lambda: __import__('server').get_current_user)):
    """Get admin dashboard statistics"""
    from server import db
    require_admin(current_user)
    
    # User stats
    total_users = await db.users.count_documents({})
    total_hosts = await db.users.count_documents({"role": "host"})
    total_guests = await db.users.count_documents({"role": "guest"})
    
    # Property stats
    total_properties = await db.properties.count_documents({})
    approved_properties = await db.properties.count_documents({"is_approved": True})
    pending_properties = await db.properties.count_documents({"is_approved": False})
    
    # Booking stats
    total_bookings = await db.bookings.count_documents({})
    pending_bookings = await db.bookings.count_documents({"status": "pending"})
    confirmed_bookings = await db.bookings.count_documents({"status": "confirmed"})
    
    # Revenue calculation
    bookings = await db.bookings.find({"status": {"$in": ["confirmed", "completed"]}}).to_list(10000)
    total_revenue = sum([b.get("total_price", 0) for b in bookings])
    platform_earnings = total_revenue * 0.15  # 15% platform fee
    
    return {
        "total_users": total_users,
        "total_hosts": total_hosts,
        "total_guests": total_guests,
        "total_properties": total_properties,
        "approved_properties": approved_properties,
        "pending_properties": pending_properties,
        "total_bookings": total_bookings,
        "pending_bookings": pending_bookings,
        "confirmed_bookings": confirmed_bookings,
        "total_revenue": total_revenue,
        "platform_earnings": platform_earnings
    }

@router.get("/properties")
async def get_admin_properties(status: str = "all", current_user = Depends(lambda: __import__('server').get_current_user)):
    """Get all properties with optional status filter"""
    from server import db
    require_admin(current_user)
    
    query = {}
    if status == "pending":
        query["is_approved"] = False
    elif status == "approved":
        query["is_approved"] = True
    
    properties = await db.properties.find(query).to_list(100)
    results = []
    for p in properties:
        if 'id' not in p or not p['id']:
            p['id'] = str(p['_id'])
        del p['_id']
        results.append(p)
    return results

@router.get("/properties/pending")
async def get_pending_properties(current_user = Depends(lambda: __import__('server').get_current_user)):
    """Get properties pending approval"""
    from server import db
    require_admin(current_user)
    
    properties = await db.properties.find({"is_approved": False}).to_list(100)
    results = []
    for p in properties:
        if 'id' not in p or not p['id']:
            p['id'] = str(p['_id'])
        del p['_id']
        results.append(p)
    return results

@router.post("/properties/{property_id}/approve")
async def approve_property(property_id: str, current_user = Depends(lambda: __import__('server').get_current_user)):
    """Approve a property listing"""
    from server import db
    require_admin(current_user)
    
    # Try UUID first, then ObjectId
    result = await db.properties.update_one(
        {"id": property_id},
        {"$set": {"is_approved": True}}
    )
    
    if result.modified_count == 0:
        try:
            result = await db.properties.update_one(
                {"_id": ObjectId(property_id)},
                {"$set": {"is_approved": True}}
            )
        except:
            pass
    
    if result.modified_count == 0:
        raise HTTPException(status_code=404, detail="Property not found")
    
    return {"message": "Property approved successfully"}

@router.post("/properties/{property_id}/reject")
async def reject_property(property_id: str, current_user = Depends(lambda: __import__('server').get_current_user)):
    """Reject/delete a property listing"""
    from server import db
    require_admin(current_user)
    
    result = await db.properties.delete_one({"id": property_id})
    
    if result.deleted_count == 0:
        try:
            result = await db.properties.delete_one({"_id": ObjectId(property_id)})
        except:
            pass
    
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Property not found")
    
    return {"message": "Property rejected and removed"}

@router.get("/hosts")
async def get_admin_hosts(current_user = Depends(lambda: __import__('server').get_current_user)):
    """Get all hosts"""
    from server import db
    require_admin(current_user)
    
    hosts = await db.users.find({"role": "host"}).to_list(100)
    
    results = []
    for host in hosts:
        property_count = await db.properties.count_documents({"host_id": str(host['_id'])})
        host_bookings = await db.bookings.find({"host_id": str(host['_id'])}).to_list(100)
        total_earnings = sum([b.get('total_price', 0) * 0.85 for b in host_bookings])
        
        host['id'] = str(host['_id'])
        del host['_id']
        host['property_count'] = property_count
        host['total_earnings'] = total_earnings
        if 'hashed_password' in host:
            del host['hashed_password']
        
        results.append(host)
    
    return results

@router.post("/hosts/{host_id}/toggle-status")
async def toggle_host_status(host_id: str, current_user = Depends(lambda: __import__('server').get_current_user)):
    """Toggle host active status"""
    from server import db
    require_admin(current_user)
    
    host = await db.users.find_one({"_id": ObjectId(host_id)})
    if not host:
        raise HTTPException(status_code=404, detail="Host not found")
    
    new_status = not host.get("is_active", True)
    await db.users.update_one(
        {"_id": ObjectId(host_id)},
        {"$set": {"is_active": new_status}}
    )
    
    return {"message": f"Host {'activated' if new_status else 'deactivated'}", "is_active": new_status}

@router.get("/guests")
async def get_admin_guests(current_user = Depends(lambda: __import__('server').get_current_user)):
    """Get all guests"""
    from server import db
    require_admin(current_user)
    
    guests = await db.users.find({"role": "guest"}).to_list(100)
    
    results = []
    for guest in guests:
        booking_count = await db.bookings.count_documents({"guest_id": str(guest['_id'])})
        
        guest['id'] = str(guest['_id'])
        del guest['_id']
        guest['booking_count'] = booking_count
        if 'hashed_password' in guest:
            del guest['hashed_password']
        
        results.append(guest)
    
    return results

@router.post("/guests/{guest_id}/toggle-status")
async def toggle_guest_status(guest_id: str, current_user = Depends(lambda: __import__('server').get_current_user)):
    """Toggle guest active status"""
    from server import db
    require_admin(current_user)
    
    guest = await db.users.find_one({"_id": ObjectId(guest_id)})
    if not guest:
        raise HTTPException(status_code=404, detail="Guest not found")
    
    new_status = not guest.get("is_active", True)
    await db.users.update_one(
        {"_id": ObjectId(guest_id)},
        {"$set": {"is_active": new_status}}
    )
    
    return {"message": f"Guest {'activated' if new_status else 'deactivated'}", "is_active": new_status}

@router.get("/bookings")
async def get_admin_bookings(status: Optional[str] = None, current_user = Depends(lambda: __import__('server').get_current_user)):
    """Get all bookings"""
    from server import db
    require_admin(current_user)
    
    query = {}
    if status:
        query["status"] = status
    
    bookings = await db.bookings.find(query, {"_id": 0}).sort("created_at", -1).to_list(100)
    
    # Enrich with property and user details
    for booking in bookings:
        prop = await db.properties.find_one({"id": booking.get("property_id")})
        if not prop:
            try:
                prop = await db.properties.find_one({"_id": ObjectId(booking.get("property_id"))})
            except:
                pass
        
        if prop:
            booking["property_name"] = prop.get("title")
            booking["property_image"] = prop.get("images", [None])[0]
        
        guest = await db.users.find_one({"_id": ObjectId(booking.get("guest_id"))})
        host = await db.users.find_one({"_id": ObjectId(booking.get("host_id"))})
        
        if guest:
            booking["guest_name"] = guest.get("name")
        if host:
            booking["host_name"] = host.get("name")
    
    return bookings

@router.get("/reports/overview")
async def get_reports_overview(period: str = "month", current_user = Depends(lambda: __import__('server').get_current_user)):
    """Get reports overview"""
    from server import db
    require_admin(current_user)
    
    now = datetime.now(timezone.utc)
    
    if period == "week":
        start_date = now - timedelta(days=7)
    elif period == "month":
        start_date = now - timedelta(days=30)
    elif period == "year":
        start_date = now - timedelta(days=365)
    else:
        start_date = now - timedelta(days=30)
    
    # Get bookings in period
    bookings = await db.bookings.find({
        "created_at": {"$gte": start_date}
    }).to_list(10000)
    
    total_bookings = len(bookings)
    total_revenue = sum([b.get("total_price", 0) for b in bookings])
    confirmed = len([b for b in bookings if b.get("status") == "confirmed"])
    
    # New users in period
    new_users = await db.users.count_documents({
        "created_at": {"$gte": start_date}
    })
    
    # New properties in period
    new_properties = await db.properties.count_documents({
        "created_at": {"$gte": start_date}
    })
    
    return {
        "period": period,
        "total_bookings": total_bookings,
        "total_revenue": total_revenue,
        "confirmed_bookings": confirmed,
        "new_users": new_users,
        "new_properties": new_properties,
        "platform_earnings": total_revenue * 0.15
    }
