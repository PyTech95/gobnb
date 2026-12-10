from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime, timezone
import httpx
import asyncio
from icalendar import Calendar
import os

router = APIRouter(prefix="/ota", tags=["OTA Sync"])

class OTAChannel(BaseModel):
    id: Optional[str] = None
    property_id: str
    platform: str  # airbnb, booking, goibibo, makemytrip
    ical_url: Optional[str] = None
    api_key: Optional[str] = None
    last_sync: Optional[str] = None
    status: str = "pending"
    sync_errors: List[str] = []

class SyncResult(BaseModel):
    channel_id: str
    status: str
    events_imported: int
    errors: List[str]

def get_db():
    from server import db
    return db

async def parse_ical_url(url: str) -> List[dict]:
    """Parse iCal URL and extract booking events"""
    events = []
    try:
        async with httpx.AsyncClient() as client:
            response = await client.get(url, timeout=30.0)
            response.raise_for_status()
            
            cal = Calendar.from_ical(response.text)
            for component in cal.walk():
                if component.name == "VEVENT":
                    event = {
                        "summary": str(component.get('summary', 'Blocked')),
                        "start": component.get('dtstart').dt.isoformat() if component.get('dtstart') else None,
                        "end": component.get('dtend').dt.isoformat() if component.get('dtend') else None,
                        "uid": str(component.get('uid', '')),
                        "description": str(component.get('description', ''))
                    }
                    events.append(event)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Failed to parse iCal: {str(e)}")
    
    return events

async def sync_channel_bookings(channel: dict, db) -> SyncResult:
    """Sync bookings from an OTA channel"""
    errors = []
    events_imported = 0
    
    try:
        if channel.get('ical_url'):
            events = await parse_ical_url(channel['ical_url'])
            
            for event in events:
                # Create blocked date or booking record
                blocked_date = {
                    "property_id": channel['property_id'],
                    "source": channel['platform'],
                    "source_uid": event.get('uid'),
                    "start_date": event.get('start'),
                    "end_date": event.get('end'),
                    "summary": event.get('summary'),
                    "synced_at": datetime.now(timezone.utc).isoformat()
                }
                
                # Upsert based on source_uid
                await db.blocked_dates.update_one(
                    {"source_uid": event.get('uid'), "property_id": channel['property_id']},
                    {"$set": blocked_date},
                    upsert=True
                )
                events_imported += 1
                
    except Exception as e:
        errors.append(str(e))
    
    # Update channel last_sync
    await db.ota_channels.update_one(
        {"_id": channel['_id']},
        {"$set": {
            "last_sync": datetime.now(timezone.utc).isoformat(),
            "status": "active" if not errors else "error",
            "sync_errors": errors
        }}
    )
    
    return SyncResult(
        channel_id=str(channel['_id']),
        status="success" if not errors else "error",
        events_imported=events_imported,
        errors=errors
    )

@router.get("/channels/{property_id}")
async def get_ota_channels(property_id: str):
    """Get all OTA channels for a property"""
    db = get_db()
    channels = await db.ota_channels.find({"property_id": property_id}).to_list(100)
    for c in channels:
        c['id'] = str(c['_id'])
        del c['_id']
    return channels

@router.post("/channels")
async def create_ota_channel(channel: OTAChannel):
    """Create a new OTA channel connection"""
    db = get_db()
    
    channel_dict = channel.dict()
    channel_dict['created_at'] = datetime.now(timezone.utc).isoformat()
    channel_dict['status'] = 'pending'
    
    result = await db.ota_channels.insert_one(channel_dict)
    channel_dict['id'] = str(result.inserted_id)
    
    return {"message": "OTA channel created", "channel": channel_dict}

@router.post("/sync/{channel_id}")
async def sync_ota_channel(channel_id: str):
    """Manually trigger sync for an OTA channel"""
    db = get_db()
    from bson import ObjectId
    
    channel = await db.ota_channels.find_one({"_id": ObjectId(channel_id)})
    if not channel:
        raise HTTPException(status_code=404, detail="Channel not found")
    
    result = await sync_channel_bookings(channel, db)
    return result

@router.post("/sync-all/{property_id}")
async def sync_all_channels(property_id: str):
    """Sync all OTA channels for a property"""
    db = get_db()
    channels = await db.ota_channels.find({"property_id": property_id}).to_list(100)
    
    results = []
    for channel in channels:
        result = await sync_channel_bookings(channel, db)
        results.append(result)
    
    return {"message": f"Synced {len(results)} channels", "results": results}

@router.delete("/channels/{channel_id}")
async def delete_ota_channel(channel_id: str):
    """Delete an OTA channel"""
    db = get_db()
    from bson import ObjectId
    
    result = await db.ota_channels.delete_one({"_id": ObjectId(channel_id)})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Channel not found")
    
    return {"message": "Channel deleted"}

@router.get("/blocked-dates/{property_id}")
async def get_blocked_dates(property_id: str):
    """Get all blocked dates from OTA sync for a property"""
    db = get_db()
    blocked = await db.blocked_dates.find({"property_id": property_id}).to_list(1000)
    for b in blocked:
        b['id'] = str(b['_id'])
        del b['_id']
    return blocked
