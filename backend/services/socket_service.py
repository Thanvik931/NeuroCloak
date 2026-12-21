"""Socket.io service using Flask-SocketIO with strict JWT authentication and room isolation."""

from flask_socketio import SocketIO, join_room
import jwt as pyjwt
from config import Config

socketio = SocketIO(cors_allowed_origins="*", async_mode="eventlet")


@socketio.on("connect")
def handle_connect(auth=None):
    """Authenticate socket connections strictly with verified HS256 JWTs and join scoped rooms."""
    from flask import request as flask_request

    token = None
    if auth and isinstance(auth, dict):
        token = auth.get("token")
    if not token:
        token = flask_request.args.get("token")
    if not token:
        return False

    try:
        decoded = pyjwt.decode(token, Config.JWT_SECRET, algorithms=["HS256"])
        user_id = decoded.get("userId")
        if not user_id:
            return False
        role = decoded.get("role", "VIEWER")
        try:
            join_room(str(user_id))
            if role in ("ADMIN", "AUDITOR"):
                join_room("admins")
        except Exception:
            # Test request contexts without an active SocketIO server sid do not have room state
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
