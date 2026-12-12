"""
Trust & safety (App Store guideline 1.2 for apps with user-generated content):
- Anyone signed in can report a review, a chat message, a listing or a user.
- Users can block another user: neither side can then message the other, and the
  blocker no longer sees the blocked user's reviews.
- Admins see reports in Admin > Reported content and can dismiss them, remove the
  content, or suspend the user. Admins are notified of every new report.
"""
import uuid
from typing import List, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from server import User, db, get_current_user, has_perm, oid, prop_query, require_perm
from features import notify, now_utc

router = APIRouter(prefix="/api")

REASONS = {
    "spam": "Spam or scam",
    "offensive": "Offensive, hateful or abusive",
    "sexual": "Sexual or inappropriate content",
    "fake": "Fake or misleading",
    "harassment": "Harassment or threats",
    "safety": "Safety concern",
    "other": "Something else",
}
PERM = "disputes"  # sub-admins with "Chats and disputes" handle reports


class ReportIn(BaseModel):
    target_type: Literal["review", "message", "listing", "user"]
    target_id: str = Field(min_length=1, max_length=100)
    reason: str = Field(min_length=1, max_length=30)
    details: Optional[str] = Field(default=None, max_length=1000)


class ResolveIn(BaseModel):
    action: Literal["dismiss", "remove", "suspend"]
    note: Optional[str] = Field(default=None, max_length=500)


def _uid(doc) -> str:
    return str(doc.get("id") or doc.get("_id")) if doc else ""


async def _find_user(user_id: str):
    if not user_id:
        return None
    return await db.users.find_one({"$or": [{"_id": oid(user_id)}, {"id": user_id}]})


async def _target(target_type: str, target_id: str):
    """Returns (snapshot text, owner user id, extra) for the reported thing, or None."""
    if target_type == "review":
        r = await db.reviews.find_one({"id": target_id})
        if r:
            return (r.get("comment") or "", r.get("guest_id"), {"property_id": r.get("property_id")})
    elif target_type == "message":
        m = await db.messages.find_one({"$or": [{"id": target_id}, {"_id": oid(target_id)}]})
        if m:
            return (m.get("content") or "", m.get("sender_id"), {"conversation_id": m.get("conversation_id")})
    elif target_type == "listing":
        p = await db.properties.find_one(prop_query(target_id))
        if p:
            return (p.get("title") or "", p.get("host_id"), {})
    elif target_type == "user":
        u = await _find_user(target_id)
        if u:
            return (u.get("name") or "", str(u["_id"]), {})
    return None


async def blocked_between(a: str, b: str) -> bool:
    """True when either user has blocked the other."""
    if not a or not b:
        return False
    return bool(await db.user_blocks.find_one({"$or": [
        {"blocker_id": a, "blocked_id": b}, {"blocker_id": b, "blocked_id": a}]}))


async def blocked_ids_for(user_id: str) -> List[str]:
    if not user_id:
        return []
    return [d["blocked_id"] async for d in db.user_blocks.find({"blocker_id": user_id}, {"blocked_id": 1})]


@router.get("/reports/reasons")
async def report_reasons():
    return [{"id": k, "label": v} for k, v in REASONS.items()]


@router.post("/reports")
async def create_report(data: ReportIn, current_user: User = Depends(get_current_user)):
    if data.reason not in REASONS:
        raise HTTPException(status_code=400, detail="Choose a reason")
    found = await _target(data.target_type, data.target_id)
    if not found:
        raise HTTPException(status_code=404, detail="We could not find that content")
    snapshot, owner_id, extra = found
    me = str(current_user.id)
    if owner_id and str(owner_id) == me:
        raise HTTPException(status_code=400, detail="You cannot report your own content")
    dup = await db.content_reports.find_one({"reporter_id": me, "target_type": data.target_type,
                                             "target_id": data.target_id, "status": "open"})
    if dup:
        return {"message": "Thanks, we already have your report. Our team will review it within 24 hours.", "id": dup["id"]}
    owner = await _find_user(str(owner_id)) if owner_id else None
    doc = {
        "id": str(uuid.uuid4()),
        "target_type": data.target_type,
        "target_id": data.target_id,
        "reason": data.reason,
        "details": (data.details or "").strip(),
        "snapshot": snapshot[:1000],
        "owner_id": str(owner_id or ""),
        "owner_name": (owner or {}).get("name", ""),
        "reporter_id": me,
        "reporter_name": current_user.name,
        "status": "open",
        "created_at": now_utc().isoformat(),
        **extra,
    }
    await db.content_reports.insert_one(dict(doc))
    async for a in db.users.find({"role": {"$in": ["super_admin", "admin"]}, "is_active": {"$ne": False}}, {"_id": 1, "role": 1, "permissions": 1}):
        if a.get("role") == "super_admin" or PERM in (a.get("permissions") or []):
            await notify(str(a["_id"]), "report", f"New report: {data.target_type}",
                         f"{REASONS[data.reason]}: {snapshot[:100]}", "/super-admin?tab=moderation", email=True)
    return {"message": "Thanks for reporting. Our team will review it within 24 hours.", "id": doc["id"]}


# ---------------------------------------------------------------- blocking

@router.get("/blocks")
async def list_blocks(current_user: User = Depends(get_current_user)):
    items = await db.user_blocks.find({"blocker_id": str(current_user.id)}, {"_id": 0}).sort("created_at", -1).to_list(500)
    return items


@router.post("/blocks/{user_id}")
async def block_user(user_id: str, current_user: User = Depends(get_current_user)):
    me = str(current_user.id)
    other = await _find_user(user_id)
    if not other:
        raise HTTPException(status_code=404, detail="User not found")
    other_id = str(other["_id"])
    if other_id == me:
        raise HTTPException(status_code=400, detail="You cannot block yourself")
    if other.get("role") in ("super_admin", "admin"):
        raise HTTPException(status_code=400, detail="GoBnB support cannot be blocked")
    await db.user_blocks.update_one(
        {"blocker_id": me, "blocked_id": other_id},
        {"$setOnInsert": {"blocker_id": me, "blocked_id": other_id, "blocked_name": other.get("name", ""),
                          "created_at": now_utc().isoformat()}},
        upsert=True)
    return {"message": f"{other.get('name', 'User')} is blocked. You will not get messages from them.", "blocked": True}


@router.delete("/blocks/{user_id}")
async def unblock_user(user_id: str, current_user: User = Depends(get_current_user)):
    other = await _find_user(user_id)
    other_id = str(other["_id"]) if other else user_id
    await db.user_blocks.delete_many({"blocker_id": str(current_user.id), "blocked_id": other_id})
    return {"message": "Unblocked", "blocked": False}


@router.get("/blocks/status/{user_id}")
async def block_status(user_id: str, current_user: User = Depends(get_current_user)):
    me = str(current_user.id)
    other = await _find_user(user_id)
    other_id = str(other["_id"]) if other else user_id
    mine = bool(await db.user_blocks.find_one({"blocker_id": me, "blocked_id": other_id}))
    theirs = bool(await db.user_blocks.find_one({"blocker_id": other_id, "blocked_id": me}))
    return {"blocked_by_me": mine, "blocked_me": theirs}


# ---------------------------------------------------------------- admin

@router.get("/admin/reports")
async def admin_reports(status: str = "open", current_user: User = Depends(get_current_user)):
    require_perm(current_user, PERM)
    q = {} if status == "all" else {"status": status}
    items = await db.content_reports.find(q, {"_id": 0}).sort("created_at", -1).to_list(500)
    for r in items:
        r["reason_label"] = REASONS.get(r.get("reason"), r.get("reason"))
    counts = {s: await db.content_reports.count_documents({"status": s}) for s in ("open", "resolved", "dismissed")}
    return {"items": items, "counts": counts}


@router.post("/admin/reports/{report_id}/resolve")
async def resolve_report(report_id: str, data: ResolveIn, current_user: User = Depends(get_current_user)):
    require_perm(current_user, PERM)
    rep = await db.content_reports.find_one({"id": report_id})
    if not rep:
        raise HTTPException(status_code=404, detail="Report not found")
    t, tid = rep["target_type"], rep["target_id"]
    done = ""
    if data.action == "remove":
        if t == "review":
            r = await db.reviews.find_one({"id": tid})
            if r:
                r.pop("_id", None)
                await db.removed_content.insert_one({**r, "kind": "review", "removed_at": now_utc().isoformat(), "report_id": report_id})
                await db.reviews.delete_one({"id": tid})
                from features import _refresh_rating
                await _refresh_rating(r.get("property_id"))
            done = "Review removed"
        elif t == "message":
            m = await db.messages.find_one({"$or": [{"id": tid}, {"_id": oid(tid)}]})
            if m:
                await db.removed_content.insert_one({"kind": "message", "message_id": tid, "content": m.get("content"),
                                                     "removed_at": now_utc().isoformat(), "report_id": report_id})
                await db.messages.update_one({"_id": m["_id"]}, {"$set": {"content": "This message was removed by GoBnB.", "removed": True}})
            done = "Message removed"
        elif t == "listing":
            await db.properties.update_one(prop_query(tid), {"$set": {"is_approved": False, "removed_by_moderation": True}})
            done = "Listing hidden (unapproved)"
        elif t == "user":
            data.action = "suspend"
    if data.action == "suspend":
        if rep.get("owner_id"):
            owner = await _find_user(rep["owner_id"])
            if owner and owner.get("role") in ("super_admin", "admin"):
                raise HTTPException(status_code=400, detail="Admins cannot be suspended here")
            if owner:
                await db.users.update_one({"_id": owner["_id"]}, {"$set": {"is_active": False, "suspended_at": now_utc().isoformat()}})
                await db.properties.update_many({"host_id": str(owner["_id"])}, {"$set": {"is_approved": False}})
        done = "User suspended"
    status = "dismissed" if data.action == "dismiss" else "resolved"
    # Close every open report about the same thing.
    await db.content_reports.update_many(
        {"target_type": t, "target_id": tid, "status": "open"},
        {"$set": {"status": status, "action": data.action, "note": data.note or "", "resolved_by": current_user.name,
                  "resolved_at": now_utc().isoformat()}})
    await notify(rep["reporter_id"], "report", "Update on your report",
                 "Thanks for reporting. We reviewed it and took action." if status == "resolved"
                 else "Thanks for reporting. We reviewed it and found it within our rules.", "", email=False)
    return {"message": done or "Report dismissed", "status": status}
