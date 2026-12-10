"""
Chat Routes - Messaging and conversations
"""
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from typing import Optional, List
from bson import ObjectId
from datetime import datetime, timezone
import uuid

router = APIRouter(tags=["Chat"])

class MessageCreate(BaseModel):
    conversation_id: str
    content: str

class ConversationCreate(BaseModel):
    booking_id: str
    property_id: str
    host_id: str
    guest_id: str

def get_db():
    from server import db
    return db

@router.post("/conversations")
async def create_or_get_conversation(conv_data: ConversationCreate, current_user = Depends(lambda: __import__('server').get_current_user)):
    """Create or get existing conversation"""
    from server import db
    
    # Check if conversation already exists
    existing = await db.conversations.find_one({
        "booking_id": conv_data.booking_id,
        "$or": [
            {"host_id": str(current_user.id)},
            {"guest_id": str(current_user.id)}
        ]
    })
    
    if existing:
        existing['id'] = str(existing.get('id', existing.get('_id')))
        if '_id' in existing:
            del existing['_id']
        return existing
    
    # Get property and user details
    prop = await db.properties.find_one({"id": conv_data.property_id})
    if not prop:
        try:
            prop = await db.properties.find_one({"_id": ObjectId(conv_data.property_id)})
        except:
            pass
    
    host = await db.users.find_one({"_id": ObjectId(conv_data.host_id)})
    guest = await db.users.find_one({"_id": ObjectId(conv_data.guest_id)})
    
    # Create new conversation
    conversation = {
        "id": str(uuid.uuid4()),
        "booking_id": conv_data.booking_id,
        "property_id": conv_data.property_id,
        "host_id": conv_data.host_id,
        "guest_id": conv_data.guest_id,
        "property_name": prop.get("title", "Property") if prop else "Property",
        "host_name": host.get("name", "Host") if host else "Host",
        "guest_name": guest.get("name", "Guest") if guest else "Guest",
        "last_message": None,
        "last_message_time": None,
        "unread_count": 0,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.conversations.insert_one(conversation)
    del conversation['_id'] if '_id' in conversation else None
    
    return conversation

@router.get("/conversations")
async def get_conversations(current_user = Depends(lambda: __import__('server').get_current_user)):
    """Get all conversations for current user"""
    from server import db
    
    conversations = await db.conversations.find({
        "$or": [
            {"host_id": str(current_user.id)},
            {"guest_id": str(current_user.id)}
        ]
    }).sort("last_message_time", -1).to_list(100)
    
    results = []
    for conv in conversations:
        conv['id'] = str(conv.get('id', conv.get('_id')))
        if '_id' in conv:
            del conv['_id']
        
        # Count unread messages for current user
        unread = await db.messages.count_documents({
            "conversation_id": conv['id'],
            "sender_id": {"$ne": str(current_user.id)},
            "read": False
        })
        conv['unread_count'] = unread
        
        results.append(conv)
    
    return results

@router.post("/messages")
async def send_message(msg: MessageCreate, current_user = Depends(lambda: __import__('server').get_current_user)):
    """Send a message in a conversation"""
    from server import db
    
    # Verify conversation exists and user is participant
    conversation = await db.conversations.find_one({"id": msg.conversation_id})
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found")
    
    if str(current_user.id) not in [conversation.get("host_id"), conversation.get("guest_id")]:
        raise HTTPException(status_code=403, detail="Not a participant in this conversation")
    
    # Determine sender role
    sender_role = "host" if str(current_user.id) == conversation.get("host_id") else "guest"
    
    message = {
        "id": str(uuid.uuid4()),
        "conversation_id": msg.conversation_id,
        "sender_id": str(current_user.id),
        "sender_name": current_user.name,
        "sender_role": sender_role,
        "content": msg.content,
        "read": False,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.messages.insert_one(message)
    
    # Update conversation
    await db.conversations.update_one(
        {"id": msg.conversation_id},
        {"$set": {
            "last_message": msg.content,
            "last_message_time": message["created_at"]
        }}
    )
    
    del message['_id'] if '_id' in message else None
    return message

@router.get("/messages/{conversation_id}")
async def get_messages(conversation_id: str, current_user = Depends(lambda: __import__('server').get_current_user)):
    """Get all messages in a conversation"""
    from server import db
    
    # Verify user is participant
    conversation = await db.conversations.find_one({"id": conversation_id})
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found")
    
    if str(current_user.id) not in [conversation.get("host_id"), conversation.get("guest_id")]:
        raise HTTPException(status_code=403, detail="Not a participant")
    
    messages = await db.messages.find(
        {"conversation_id": conversation_id},
        {"_id": 0}
    ).sort("created_at", 1).to_list(1000)
    
    return messages

@router.post("/messages/{conversation_id}/read")
async def mark_messages_read(conversation_id: str, current_user = Depends(lambda: __import__('server').get_current_user)):
    """Mark all messages in conversation as read"""
    from server import db
    
    result = await db.messages.update_many(
        {
            "conversation_id": conversation_id,
            "sender_id": {"$ne": str(current_user.id)},
            "read": False
        },
        {"$set": {"read": True}}
    )
    
    return {"marked_read": result.modified_count}
