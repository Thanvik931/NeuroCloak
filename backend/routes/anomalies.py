"""Anomalies routes with per-user tenant isolation and proper 404 handling."""

from flask import Blueprint, jsonify, g
from bson import ObjectId
from middleware.auth import login_required, require_role
from models import serialize_doc
from models import anomaly_alert as AlertModel
from models import ai_system as SystemModel
from models import decision as DecisionModel

bp = Blueprint("anomalies", __name__, url_prefix="/api/anomalies")


@bp.route("/", methods=["GET"])
@login_required
def list_anomalies():
    try:
        anomalies = AlertModel.find_unresolved()
        is_priv = g.user.get("role") in ("ADMIN", "AUDITOR")
        owned_ids = None
        if not is_priv:
            owned_ids = {
                d["_id"]
                for d in DecisionModel.collection().find({"userId": g.user.get("userId")})
            }

        formatted = []
        for a in anomalies:
            if owned_ids is not None and a.get("decisionId") not in owned_ids:
                continue
            doc = serialize_doc(a)
            sys_info = SystemModel.find_by_id(a.get("aiSystemId"))
            if sys_info:
                doc["aiSystemId"] = serialize_doc(sys_info)
            formatted.append(doc)

        return jsonify(formatted)
    except Exception as e:
        print(f"List anomalies error: {e}")
        return jsonify({"error": "Internal server error"}), 500


@bp.route("/<alert_id>/resolve", methods=["PATCH"])
@login_required
@require_role(["ADMIN", "AUDITOR"])
def resolve_anomaly(alert_id):
    try:
        try:
            ObjectId(alert_id)
        except Exception:
            return jsonify({"error": "Invalid alert ID"}), 400
        anomaly = AlertModel.resolve(alert_id)
        if not anomaly:
            return jsonify({"error": "Anomaly alert not found"}), 404
        return jsonify(serialize_doc(anomaly))
    except Exception:
        return jsonify({"error": "Internal server error"}), 500
