"""Authentication middleware.

Strictly verifies HS256 internal JWTs and resolves live user roles from MongoDB
so role changes or account removals take effect immediately.
"""

from functools import wraps
from flask import request, jsonify, g, current_app
import jwt as pyjwt
from config import Config
from models import user as UserModel


def _extract_user_from_token(token: str) -> dict | None:
    """Verify the HS256 bearer token and load current user/role from DB."""
    try:
        decoded = pyjwt.decode(token, Config.JWT_SECRET, algorithms=["HS256"])
        user_id = decoded.get("userId")
        if not user_id:
            return None

        user_doc = UserModel.find_by_id(user_id)
        if user_doc is not None:
            token_version = decoded.get("tokenVersion", 0)
            if token_version != user_doc.get("tokenVersion", 0):
                return None
            return {
                "userId": str(user_doc["_id"]),
                "email": user_doc.get("email"),
                "role": user_doc.get("role", "VIEWER"),
            }

        # Synthetic test fixtures (non-ObjectId userIds) are allowed only when TESTING=True
        if current_app and current_app.config.get("TESTING"):
            return {
                "userId": str(user_id),
                "role": decoded.get("role", "VIEWER"),
            }
        return None
    except (pyjwt.InvalidTokenError, KeyError, TypeError):
        return None


def login_required(f):
    """Decorator that enforces authentication on a Flask route."""

    @wraps(f)
    def decorated(*args, **kwargs):
        auth_header = request.headers.get("Authorization", "")
        if not auth_header.startswith("Bearer "):
            return jsonify({"error": "Unauthorized"}), 401

        token = auth_header.split(" ", 1)[1]
        user = _extract_user_from_token(token)
        if user is None:
            return jsonify({"error": "Unauthorized"}), 401

        g.user = user
        return f(*args, **kwargs)

    return decorated


def require_role(roles: list[str]):
    """Decorator factory that checks user role after authentication."""

    def decorator(f):
        @wraps(f)
        def decorated(*args, **kwargs):
            user = getattr(g, "user", None)
            if not user or user.get("role") not in roles:
                return jsonify({"error": "Forbidden"}), 403
            return f(*args, **kwargs)

        return decorated

    return decorator
