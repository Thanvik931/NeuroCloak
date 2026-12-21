"""Socket.io service using Flask-SocketIO with strict JWT, origin, and room isolation."""

import re
from flask import current_app
from flask_socketio import SocketIO, join_room
import jwt as pyjwt
from config import Config
from models import user as UserModel

SOCKET_CORS_ORIGINS = [
    re.compile(r"^https://.*\.vercel\.app$"),
    re.compile(r"^https://.*\.onrender\.com$"),
    re.compile(r"^https://.*\.neurocloak\.ai$"),
    re.compile(r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$"),
    "https://neuro-cloak.vercel.app",
    "https://neurocloak.vercel.app",
    "https://neurocloak.ai",
    "https://www.neurocloak.ai",
]
if Config.FRONTEND_URL and Config.FRONTEND_URL not in SOCKET_CORS_ORIGINS:
    SOCKET_CORS_ORIGINS.append(Config.FRONTEND_URL)

socketio = SocketIO(cors_allowed_origins=SOCKET_CORS_ORIGINS, async_mode="eventlet")


@socketio.on("connect")
def handle_connect(auth=None):
    """Authenticate socket connections strictly via handshake auth payload (no query-string fallback)."""
    from flask import request as flask_request

    token = auth.get("token") if isinstance(auth, dict) else None
    if not token or not isinstance(token, str):
        return False

    try:
        decoded = pyjwt.decode(token, Config.JWT_SECRET, algorithms=["HS256"])
        user_id = decoded.get("userId")
        if not user_id:
            return False

        user_doc = UserModel.find_by_id(user_id)
        if user_doc is not None:
            if decoded.get("tokenVersion", 0) != user_doc.get("tokenVersion", 0):
                return False
            role = user_doc.get("role", "VIEWER")
            resolved_id = str(user_doc["_id"])
        elif current_app and current_app.config.get("TESTING"):
            role = decoded.get("role", "VIEWER")
            resolved_id = str(user_id)
        else:
            return False

        try:
            join_room(resolved_id)
            if role in ("ADMIN", "AUDITOR"):
                join_room("admins")
        except Exception:
            pass
        sid = getattr(flask_request, "sid", "unknown")
        print(f"Client connected: {sid}")
        return True
    except pyjwt.InvalidTokenError:
        print("Socket Auth Rejected")
        return False


def emit_event(event: str, data: dict, user_id: str | None = None):
    """Emit an event scoped to the owning user's room and admin/auditor room."""
    if user_id:
        socketio.emit(event, data, to=str(user_id))
    socketio.emit(event, data, to="admins")
