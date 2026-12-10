"""
Host Routes - Host-specific endpoints
"""
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from typing import Optional, List
from bson import ObjectId
from datetime import datetime, timezone
import uuid
import httpx
from icalendar import Calendar

router = APIRouter(prefix="/host", tags=["Host"])

class OTAConnection(BaseModel):
    property_id: str
    platform: str
    connection_type: str = "ical"
    ical_url: Optional[str] = None
    api_key: Optional[str] = None

def get_db():
    from server import db
    return db

@router.get("/stats")
async def get_host_stats(current_user = Depends(lambda: __import__('server').get_current_user)):
    """Get host dashboard statistics"""
    from server import db
    
    if current_user.role not in ["host", "super_admin"]:
        raise HTTPException(status_code=403, detail="Host access required")
    
    host_id = str(current_user.id)
    
    # Get property stats
    total_properties = await db.properties.count_documents({"host_id": host_id})
    active_properties = await db.properties.count_documents({"host_id": host_id, "is_approved": True})
    pending_properties = await db.properties.count_documents({"host_id": host_id, "is_approved": False})
    
    # Get booking stats
    total_bookings = await db.bookings.count_documents({"host_id": host_id})
    pending_bookings = await db.bookings.count_documents({"host_id": host_id, "status": "pending"})
    confirmed_bookings = await db.bookings.count_documents({"host_id": host_id, "status": "confirmed"})
    
    # Calculate earnings
    bookings = await db.bookings.find(
        {"host_id": host_id, "status": {"$in": ["confirmed", "completed"]}}
    ).to_list(1000)
    
    total_earnings = sum([b.get("total_price", 0) * 0.85 for b in bookings])  # 85% host share
    
    # Monthly earnings
    now = datetime.now(timezone.utc)
    monthly_bookings = [b for b in bookings if b.get("created_at") and 
                       b["created_at"].month == now.month and 
                       b["created_at"].year == now.year]
    monthly_earnings = sum([b.get("total_price", 0) * 0.85 for b in monthly_bookings])
    
    return {
        "total_properties": total_properties,
        "active_properties": active_properties,
        "pending_properties": pending_properties,
        "total_bookings": total_bookings,
        "pending_bookings": pending_bookings,
        "confirmed_bookings": confirmed_bookings,
        "total_earnings": total_earnings,
        "monthlyEarnings": monthly_earnings
    }

@router.get("/properties")
async def get_host_properties(current_user = Depends(lambda: __import__('server').get_current_user)):
    """Get all properties for the logged-in host"""
    from server import db
    
    if current_user.role not in ["host", "super_admin"]:
        raise HTTPException(status_code=403, detail="Host access required")
    
    properties = await db.properties.find({"host_id": str(current_user.id)}).to_list(100)
    results = []
    for p in properties:
        if 'id' not in p or not p.get('id'):
            p['id'] = str(p['_id'])
        if '_id' in p:
            del p['_id']
        results.append(p)
    return results

@router.post("/properties")
async def create_host_property(prop_data: dict, current_user = Depends(lambda: __import__('server').get_current_user)):
    """Create a new property listing"""
    from server import db
    
    if current_user.role not in ["host", "super_admin"]:
        raise HTTPException(status_code=403, detail="Host access required")
    
    property_doc = {
        "id": str(uuid.uuid4()),
        "host_id": str(current_user.id),
        "is_approved": False,
        "created_at": datetime.now(timezone.utc).isoformat(),
        **prop_data
    }
    
    await db.properties.insert_one(property_doc)
    
    return {"message": "Property added successfully. Pending admin approval.", "id": property_doc["id"]}

@router.put("/properties/{property_id}")
async def update_host_property(property_id: str, prop_data: dict, current_user = Depends(lambda: __import__('server').get_current_user)):
    """Update a property listing"""
    from server import db
    
    if current_user.role not in ["host", "super_admin"]:
        raise HTTPException(status_code=403, detail="Host access required")
    
    # Find property
    existing = await db.properties.find_one({
        "$or": [{"id": property_id}, {"_id": ObjectId(property_id)}],
        "host_id": str(current_user.id)
    })
    
    if not existing:
        raise HTTPException(status_code=404, detail="Property not found")
    
    # Update
    await db.properties.update_one(
        {"$or": [{"id": property_id}, {"_id": ObjectId(property_id)}]},
        {"$set": prop_data}
    )
    
    return {"message": "Property updated successfully"}

# OTA Connections
@router.get("/ota-connections")
async def get_ota_connections(current_user = Depends(lambda: __import__('server').get_current_user)):
    """Get all OTA connections for the host"""
    from server import db
    
    if current_user.role not in ["host", "super_admin"]:
        raise HTTPException(status_code=403, detail="Host access required")
    
    connections = await db.ota_connections.find(
        {"host_id": str(current_user.id)}, 
        {"_id": 0}
    ).to_list(100)
    
    return connections

@router.post("/ota-connections")
async def create_ota_connection(connection: OTAConnection, current_user = Depends(lambda: __import__('server').get_current_user)):
    """Create a new OTA connection"""
    from server import db
    
    if current_user.role not in ["host", "super_admin"]:
        raise HTTPException(status_code=403, detail="Host access required")
    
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

@router.post("/ota-connections/{connection_id}/sync")
async def sync_ota_connection(connection_id: str, current_user = Depends(lambda: __import__('server').get_current_user)):
    """Sync calendar from OTA platform"""
    from server import db
    
    if current_user.role not in ["host", "super_admin"]:
        raise HTTPException(status_code=403, detail="Host access required")
    
    connection = await db.ota_connections.find_one(
        {"id": connection_id, "host_id": str(current_user.id)}
    )
    
    if not connection:
        raise HTTPException(status_code=404, detail="Connection not found")
    
    events_imported = 0
    errors = []
    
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
                            
                            await db.blocked_dates.update_one(
                                {"source_uid": blocked_date['source_uid'], "property_id": connection['property_id']},
                                {"$set": blocked_date},
                                upsert=True
                            )
                            events_imported += 1
                            
        except httpx.HTTPError as e:
            errors.append(f"HTTP error: {str(e)}")
        except Exception as e:
            errors.append(f"Error: {str(e)}")
    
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

@router.delete("/ota-connections/{connection_id}")
async def delete_ota_connection(connection_id: str, current_user = Depends(lambda: __import__('server').get_current_user)):
    """Delete an OTA connection"""
    from server import db
    
    if current_user.role not in ["host", "super_admin"]:
        raise HTTPException(status_code=403, detail="Host access required")
    
    result = await db.ota_connections.delete_one(
        {"id": connection_id, "host_id": str(current_user.id)}
    )
    
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Connection not found")
    
    return {"message": "Connection deleted"}

@router.get("/blocked-dates/{property_id}")
async def get_blocked_dates(property_id: str, current_user = Depends(lambda: __import__('server').get_current_user)):
    """Get blocked dates from OTA sync"""
    from server import db
    
    if current_user.role not in ["host", "super_admin"]:
        raise HTTPException(status_code=403, detail="Host access required")
    
    blocked = await db.blocked_dates.find(
        {"property_id": property_id, "host_id": str(current_user.id)},
        {"_id": 0}
    ).to_list(1000)
    
    return blocked
