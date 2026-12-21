"""User collection – replaces models/User.ts."""

from datetime import datetime, timezone
from bson import ObjectId
from lib.mongodb import get_db


def collection():
    return get_db()["users"]


def ensure_indexes():
    col = collection()
    col.create_index("email", unique=True)


def create_user(email: str, password_hash: str, role: str = "VIEWER") -> dict:
    doc = {
        "email": email.lower().strip(),
        "passwordHash": password_hash,
        "role": role,
        "tokenVersion": 0,
        "createdAt": datetime.now(timezone.utc),
        "updatedAt": datetime.now(timezone.utc),
    }
    result = collection().insert_one(doc)
    doc["_id"] = result.inserted_id
    return doc


def find_by_email(email: str) -> dict | None:
    return collection().find_one({"email": email.lower().strip()})


def find_by_id(user_id) -> dict | None:
    try:
        return collection().find_one({"_id": ObjectId(user_id)})
    except Exception:
        return None


def update_role(user_id, new_role: str) -> dict | None:
    try:
        return collection().find_one_and_update(
            {"_id": ObjectId(user_id)},
            {"$set": {"role": new_role, "updatedAt": datetime.now(timezone.utc)}},
            return_document=True,
        )
    except Exception:
        return None
