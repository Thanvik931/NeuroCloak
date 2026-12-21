"""Systems routes with domain/rule validation, pagination bounds, and scoped health."""

from flask import Blueprint, request, jsonify, g
from bson import ObjectId
from middleware.auth import login_required, require_role
from models import serialize_doc, serialize_docs
from models import ai_system as SystemModel
from models import governance_rule as GovModel
from models import decision as DecisionModel
from models import bias_flag as BiasFlagModel
from services.health_score import calculate_health_score

bp = Blueprint("systems", __name__, url_prefix="/api/systems")


def _parse_pagination():
    try:
        page = int(request.args.get("page", 1))
        limit = int(request.args.get("limit", 10))
    except (ValueError, TypeError):
        return None, None, "page and limit must be integers"
    if page < 1 or limit < 1 or limit > 100:
        return None, None, "page must be >= 1 and limit must be between 1 and 100"
    return page, limit, None


@bp.route("", methods=["GET"], strict_slashes=False)
@bp.route("/", methods=["GET"], strict_slashes=False)
@login_required
def list_systems():
    try:
        page, limit, err = _parse_pagination()
        if err:
            return jsonify({"error": err}), 400
        systems, total = SystemModel.find_active(page, limit)
        return jsonify({
            "data": serialize_docs(systems),
            "meta": {
                "total": total,
                "page": page,
                "limit": limit,
                "totalPages": -(-total // limit),
            },
        })
    except Exception as e:
        print(f"List systems error: {e}")
        return jsonify({"error": "Internal server error"}), 500


@bp.route("", methods=["POST"], strict_slashes=False)
@bp.route("/", methods=["POST"], strict_slashes=False)
@login_required
@require_role(["ADMIN"])
def create_system():
    try:
        body = request.get_json(force=True) or {}
        name = (body.get("name") or "").strip()
        domain = (body.get("domain") or "").strip().lower()
        if not name or not domain:
            return jsonify({"error": "System name and domain are required"}), 400
        if domain not in SystemModel.VALID_DOMAINS:
            return jsonify({
                "error": f"Unsupported domain '{domain}'. Supported domains: {SystemModel.VALID_DOMAINS}"
            }), 400
        payload = dict(body)
        payload["name"] = name
        payload["domain"] = domain
        system = SystemModel.create(payload)
        return jsonify(serialize_doc(system)), 201
    except Exception:
        return jsonify({"error": "Internal server error"}), 500


@bp.route("/<system_id>", methods=["GET"])
@login_required
def get_system(system_id):
    try:
        system = SystemModel.find_by_id(system_id)
        if not system:
            return jsonify({"error": "System not found"}), 404
        rules = GovModel.find_active_by_system(system_id)
        doc = serialize_doc(system)
        doc["rules"] = serialize_docs(rules)
        return jsonify(doc)
    except Exception:
        return jsonify({"error": "Internal server error"}), 500


@bp.route("/<system_id>", methods=["PATCH"])
@login_required
@require_role(["ADMIN"])
def update_system(system_id):
    try:
        body = request.get_json(force=True) or {}
        updates = {}
        if "domain" in body:
            dom = str(body["domain"]).strip().lower()
            if dom not in SystemModel.VALID_DOMAINS:
                return jsonify({"error": f"Unsupported domain '{dom}'"}), 400
            updates["domain"] = dom
        for key in ["name", "description", "isActive",
                    "accuracy", "precision", "recall", "fairnessScore",
                    "trainingDatasetSize"]:
            if key in body:
                updates[key] = body[key]

        system = SystemModel.update_by_id(system_id, updates)
        if not system:
            return jsonify({"error": "System not found"}), 404
        return jsonify(serialize_doc(system))
    except Exception:
        return jsonify({"error": "Internal server error"}), 500


@bp.route("/<system_id>/rules", methods=["GET"])
@login_required
def get_rules(system_id):
    try:
        rules = GovModel.find_active_by_system(system_id)
        return jsonify(serialize_docs(rules))
    except Exception:
        return jsonify({"error": "Internal server error"}), 500


@bp.route("/<system_id>/rules", methods=["POST"])
@login_required
@require_role(["ADMIN"])
def create_rule(system_id):
    try:
        system = SystemModel.find_by_id(system_id)
        if not system:
            return jsonify({"error": "System not found"}), 404

        body = request.get_json(force=True) or {}
        name = (body.get("name") or "").strip()
        category = (body.get("category") or "").strip().lower()
        condition = body.get("condition")

        if not name or not category:
            return jsonify({"error": "Rule name and category are required"}), 400
        if category not in GovModel.VALID_CATEGORIES:
            return jsonify({
                "error": f"Invalid rule category '{category}'. Allowed: {GovModel.VALID_CATEGORIES}"
            }), 400
        if condition is not None:
            if not isinstance(condition, dict) or not {"field", "op", "value"}.issubset(condition.keys()):
                return jsonify({
                    "error": "Rule condition must be an object with keys: field, op, value"
                }), 400
            if condition.get("op") not in ("<", "<=", ">", ">=", "==", "!="):
                return jsonify({"error": "Rule condition op must be one of <, <=, >, >=, ==, !="}), 400

        rule = GovModel.create({
            "aiSystemId": system_id,
            "name": name,
            "description": (body.get("description") or "").strip(),
            "category": category,
            "condition": condition,
        })
        return jsonify(serialize_doc(rule)), 201
    except ValueError as e:
        return jsonify({"error": str(e)}), 400
    except Exception:
        return jsonify({"error": "Internal server error"}), 500


@bp.route("/<system_id>/health", methods=["GET"])
@login_required
def get_health(system_id):
    try:
        is_priv = g.user.get("role") in ("ADMIN", "AUDITOR")
        scoped_user_id = None if is_priv else g.user.get("userId")
        decisions = DecisionModel.find_by_system(system_id, limit=50, user_id=scoped_user_id)
        if not decisions:
            return jsonify({"score": 0, "grade": "Needs Data", "trend": "stable", "metrics": None})

        decision_ids = [d["_id"] for d in decisions]
        bias_flags = BiasFlagModel.find_by_decisions(decision_ids)

        total_compliance = sum(d["ethicalComplianceRate"] for d in decisions)
        total_transparency = sum(d["transparencyIndex"] for d in decisions)
        blocked_count = sum(1 for d in decisions if d["status"] == "BLOCKED")
        total_bias = len(bias_flags)
        corrected_bias = sum(1 for b in bias_flags if b.get("corrected"))

        n = len(decisions)
        avg_compliance = total_compliance / n
        avg_transparency = total_transparency / n
        avg_cog = sum(d.get("cognitiveConsistency", 0) for d in decisions) / n
        not_blocked_ratio = 1 - (blocked_count / n)
        corrected_ratio = 1 if total_bias == 0 else corrected_bias / total_bias

        score = calculate_health_score({
            "ethicalComplianceRate": avg_compliance,
            "transparencyIndex": avg_transparency,
            "cognitiveConsistency": avg_cog,
            "selfRepairEfficiency": corrected_ratio,
        })

        if score >= 90:
            grade = "Excellent"
        elif score >= 75:
            grade = "Good"
        elif score < 50:
            grade = "Critical"
        else:
            grade = "Needs Review"

        trend = "improving" if score >= 85 else ("declining" if score < 60 else "stable")

        return jsonify({
            "score": round(score),
            "grade": grade,
            "trend": trend,
            "metrics": {
                "avgCompliance": round(avg_compliance * 100),
                "avgTransparency": round(avg_transparency * 100),
                "notBlockedRatio": round(not_blocked_ratio * 100),
                "correctedRatio": round(corrected_ratio * 100),
            },
        })
    except Exception as e:
        print(f"Health error: {e}")
        return jsonify({"error": "Internal server error"}), 500
