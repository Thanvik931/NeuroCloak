"""Chat routes – powered by scoped Gemini / deterministic Governance Intelligence.

POST /api/chat
"""

import logging
from flask import Blueprint, request, jsonify, g
from middleware.auth import login_required
from lib.limiter import limiter
from services.gemini_governance_agent import query_governance_officer

logger = logging.getLogger(__name__)

bp = Blueprint("chat", __name__, url_prefix="/api/chat")

MAX_MESSAGE_LEN = 2000
MAX_HISTORY_ITEMS = 10
MAX_HISTORY_TEXT_LEN = 1000


@bp.route("/", methods=["POST"])
@login_required
@limiter.limit("20 per minute")
def chat():
    """Handle conversational AI governance inquiries strictly scoped to caller permissions."""
    try:
        body = request.get_json(force=True) if request.data else {}
        if not isinstance(body, dict):
            return jsonify({"error": "Request body must be a JSON object"}), 400

        message = str(body.get("message") or "").strip()
        raw_history = body.get("history", [])

        if not message:
            return jsonify({
                "response": "Please provide a query or question regarding your AI systems, decisions, or governance policies.",
                "engine": "validation"
            }), 400
        if len(message) > MAX_MESSAGE_LEN:
            return jsonify({"error": f"Message cannot exceed {MAX_MESSAGE_LEN} characters"}), 400
        if not isinstance(raw_history, list):
            return jsonify({"error": "history must be an array"}), 400

        sanitized_history = []
        for item in raw_history[-MAX_HISTORY_ITEMS:]:
            if not isinstance(item, dict):
                continue
            role = "user" if item.get("role") == "user" else "model"
            text_part = str(item.get("content") or item.get("text") or "")[:MAX_HISTORY_TEXT_LEN]
            if text_part:
                sanitized_history.append({"role": role, "content": text_part})

        result = query_governance_officer(
            message=message,
            history=sanitized_history,
            user_id=g.user.get("userId"),
            role=g.user.get("role", "VIEWER"),
        )
        return jsonify({
            "response": result["response"],
            "engine": result.get("engine", "grounded_fallback"),
            "status": "success"
        })
    except Exception as e:
        logger.error(f"Chat route error: {e}", exc_info=True)
        return jsonify({"error": "Assistant logic error"}), 500
