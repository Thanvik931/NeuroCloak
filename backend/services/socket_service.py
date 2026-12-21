"""Socket.io service – replaces services/socketService.ts.

Uses Flask-SocketIO.  The ``init_socketio`` function is called from ``app.py``
to bind to the Flask app.  ``emit_event`` broadcasts to all connected clients.
"""

from flask_socketio import SocketIO
import jwt as pyjwt
from config import Config

socketio = SocketIO(cors_allowed_origins="*", async_mode="eventlet")


@socketio.on("connect")
def handle_connect(auth=None):
    """Authenticate socket connections strictly with verified HS256 JWTs."""
    from flask import request as flask_request

    token = None
    if auth and isinstance(auth, dict):
        token = auth.get("token")
    if not token:
        token = flask_request.args.get("token")
    if not token:
        return False  # reject connection

    try:
        decoded = pyjwt.decode(token, Config.JWT_SECRET, algorithms=["HS256"])
        if not decoded.get("userId"):
            return False
        sid = getattr(flask_request, "sid", "unknown")
        print(f"Client connected: {sid}")
        return True
    except pyjwt.InvalidTokenError:
        print("Socket Auth Rejected")
        return False


def emit_event(event: str, data: dict):
    """Broadcast an event to all connected clients."""
    socketio.emit(event, data)
