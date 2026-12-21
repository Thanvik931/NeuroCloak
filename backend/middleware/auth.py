"""Authentication middleware.

Provides ``login_required`` and ``require_role`` decorators that strictly
verify signed HS256 internal JWT tokens. Unverified tokens are always rejected.
"""

from functools import wraps
from flask import request, jsonify, g
import jwt as pyjwt
from config import Config


def _extract_user_from_token(token: str) -> dict | None:
    """Verify the HS256 bearer token and return user info, or None if invalid."""
    try:
        decoded = pyjwt.decode(token, Config.JWT_SECRET, algorithms=["HS256"])
        user_id = decoded.get("userId")
        if not user_id:
            return None
        return {
            "userId": str(user_id),
            "role": decoded.get("role", "VIEWER"),
        }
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
