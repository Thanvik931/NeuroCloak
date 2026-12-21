"""Decisions routes – replaces routes/decisions.ts.

POST /api/decisions/simulate
POST /api/decisions/:id/verify
GET  /api/decisions
GET  /api/decisions/:id
GET  /api/decisions/:id/trace
PATCH /api/decisions/:id/flag
"""

import threading
from flask import Blueprint, request, jsonify, g
from bson import ObjectId
from middleware.auth import login_required, require_role
from models import serialize_doc, serialize_docs
from models import decision as DecisionModel
from models import reasoning_step as StepModel
from models import bias_flag as BiasFlagModel
from models import ethics_check as EthicsModel
from models import ai_system as SystemModel
from services.cdt_simulator import cdt_simulate
from services.socket_service import emit_event
from services.anomaly_detector import detect_anomalies
from services import ai_service
from lib.redis_client import cache_delete

bp = Blueprint("decisions", __name__, url_prefix="/api/decisions")


def _is_privileged() -> bool:
    return g.user.get("role") in ("ADMIN", "AUDITOR")


def _can_access_decision(decision: dict) -> bool:
    if _is_privileged():
        return True
    return str(decision.get("userId")) == str(g.user.get("userId"))


# 1. Audit a decision with AI
@bp.route("/<decision_id>/verify", methods=["POST"])
@login_required
def verify_decision(decision_id):
    try:
        decision = DecisionModel.find_by_id(decision_id)
        if not decision:
            return jsonify({"error": "Decision not found"}), 404
        if not _can_access_decision(decision):
            return jsonify({"error": "Forbidden"}), 403

        from services.gemini_governance_agent import explain_decision_trace
        explanation_result = explain_decision_trace(
            decision_id,
            user_id=g.user.get("userId"),
            role=g.user.get("role", "VIEWER"),
        )

        # Compute backward-compatible metrics for existing consumers
        conf = float(decision.get("confidenceScore", 0.95))
        ethical_rate = float(decision.get("ethicalComplianceRate", 1.0))
        ethical_label = "HIGH" if ethical_rate >= 0.8 else ("MODERATE" if ethical_rate >= 0.5 else "CRITICAL")

        legacy_data = {
            "accuracyScore": round(conf, 4),
            "ethicalRating": ethical_label,
            "commentary": explanation_result.get("explanation", "Reasoning steps verified."),
            "explanation": explanation_result.get("explanation", ""),
            "verified": explanation_result.get("verified", True),
            "trace": explanation_result.get("trace", {}),
        }

        return jsonify({
            "data": legacy_data,
            "explanation": explanation_result.get("explanation", ""),
            "verified": explanation_result.get("verified", True),
            "trace": explanation_result.get("trace", {}),
        })
    except Exception as e:
        print(f"Verify error: {e}")
        return jsonify({"error": "Internal server error during audit"}), 500


# 2. Simulate Decision
@bp.route("/simulate", methods=["POST"])
@login_required
def simulate():
    try:
        body = request.get_json(force=True) or {}
        if not isinstance(body, dict):
            return jsonify({"error": "Request body must be a JSON object"}), 400
        ai_system_id = body.get("aiSystemId")
        input_data = body.get("inputData")

        if not ai_system_id:
            return jsonify({"error": "aiSystemId is required"}), 400

        if isinstance(input_data, str):
            try:
                import json
                parsed_str = json.loads(input_data)
                if not isinstance(parsed_str, dict):
                    return jsonify({"error": "inputData JSON must decode to a non-empty object"}), 400
                input_data = parsed_str
            except Exception:
                return jsonify({"error": "inputData string must be a valid JSON object"}), 400

        if not isinstance(input_data, dict) or len(input_data) == 0:
            return jsonify({"error": "inputData must be a non-empty JSON object"}), 400

        system = SystemModel.find_by_id(ai_system_id)
        if not system:
            return jsonify({"error": "AI System not found"}), 404

        input_data = dict(input_data)
        for ctrl_key in ("_auto_repair_enabled", "_battle_mode", "_bias_injection_probability", "_threshold_calibration"):
            if ctrl_key in body and ctrl_key not in input_data:
                input_data[ctrl_key] = body[ctrl_key]

        sim_result = cdt_simulate(ai_system_id, system["domain"], input_data)

        # 1. Create Decision
        decision = DecisionModel.create({
            "aiSystemId": ai_system_id,
            "userId": g.user.get("userId"),
            "inputData": input_data,
            "outputDecision": sim_result["outputDecision"],
            "confidenceScore": sim_result["confidenceScore"],
            "cognitiveConsistency": sim_result["cognitiveConsistency"],
            "transparencyIndex": sim_result["transparencyIndex"],
            "ethicalComplianceRate": sim_result["ethicalComplianceRate"],
            "adaptationSpeed": sim_result["adaptationSpeed"],
            "selfRepairEfficiency": sim_result["selfRepairEfficiency"],
            "disparityReduction": sim_result.get("disparityReduction", 0.0),
            "status": sim_result["status"],
        })
        decision_id = decision["_id"]

        # 2. Insert Trace Steps
        if sim_result.get("reasoningTrace"):
            for s in sim_result["reasoningTrace"]:
                s["decisionId"] = decision_id
            StepModel.insert_many(sim_result["reasoningTrace"])

        # 3. Insert Bias Flags
        if sim_result.get("biasFlags"):
            for b in sim_result["biasFlags"]:
                b["decisionId"] = decision_id
            BiasFlagModel.insert_many(sim_result["biasFlags"])

        # 4. Insert Ethics Checks
        if sim_result.get("ethicsChecks"):
            for e in sim_result["ethicsChecks"]:
                e["decisionId"] = decision_id
            EthicsModel.insert_many(sim_result["ethicsChecks"])

        # Populate the system info
        populated = serialize_doc(decision)
        populated["aiSystem"] = serialize_doc(system)

        emit_event("new_decision", populated, user_id=g.user.get("userId"))

        # Async anomaly detection
        threading.Thread(
            target=detect_anomalies,
            args=(decision, ai_system_id),
            daemon=True,
        ).start()

        # Invalidate Redis cache (global and per-user)
        cache_delete("analytics:summary:all")
        if g.user.get("userId"):
            cache_delete(f"analytics:summary:{g.user.get('userId')}")
        cache_delete("analytics:metrics")

        # Build response matching original shape with JSON-safe serialized subdocuments
        response = {
            **populated,
            "modelProbability": sim_result.get("modelProbability"),
            "appliedThreshold": sim_result.get("appliedThreshold"),
            "reasoningTrace": serialize_docs(sim_result["reasoningTrace"]),
            "ethicsChecks": serialize_docs(sim_result["ethicsChecks"]),
            "biasFlags": serialize_docs(sim_result["biasFlags"]),
            "disparityReduction": sim_result.get("disparityReduction", 0.0),
        }
        return jsonify(response), 201

    except ValueError as e:
        return jsonify({"error": str(e)}), 400
    except Exception as e:
        print(f"Simulation error: {e}")
        return jsonify({"error": "Internal server error"}), 500


# 3. GET all decisions (paginated)
@bp.route("/", methods=["GET"])
@login_required
def list_decisions():
    try:
        try:
            page = int(request.args.get("page", 1))
            limit = int(request.args.get("limit", 10))
        except (ValueError, TypeError):
            return jsonify({"error": "page and limit must be integers"}), 400
        if page < 1 or limit < 1 or limit > 100:
            return jsonify({"error": "page must be >= 1 and limit must be between 1 and 100"}), 400
        system_id = request.args.get("systemId") or request.args.get("aiSystemId")
        status = request.args.get("status")
        date_from = request.args.get("dateFrom")
        date_to = request.args.get("dateTo")

        filter_dict: dict = {}
        if not _is_privileged():
            filter_dict["userId"] = g.user.get("userId")
        if system_id:
            filter_dict["aiSystemId"] = ObjectId(system_id)
        if status:
            filter_dict["status"] = status
        if date_from or date_to:
            filter_dict["createdAt"] = {}
            if date_from:
                from datetime import datetime
                filter_dict["createdAt"]["$gte"] = datetime.fromisoformat(date_from)
            if date_to:
                from datetime import datetime
                filter_dict["createdAt"]["$lte"] = datetime.fromisoformat(date_to)

        decisions_raw, total = DecisionModel.find_paginated(filter_dict, page, limit)

        # Populate aiSystemId with system name/domain
        decisions = []
        for d in decisions_raw:
            doc = serialize_doc(d)
            sys_info = SystemModel.find_by_id(d.get("aiSystemId"))
            doc["aiSystem"] = serialize_doc(sys_info) if sys_info else str(d.get("aiSystemId"))
            decisions.append(doc)

        return jsonify({
            "data": decisions,
            "meta": {
                "total": total,
                "page": page,
                "limit": limit,
                "totalPages": -(-total // limit),  # ceiling division
            },
        })
    except Exception as e:
        print(f"List decisions error: {e}")
        return jsonify({"error": "Internal server error"}), 500


# 4. GET single decision detail
@bp.route("/<decision_id>", methods=["GET"])
@login_required
def get_decision(decision_id):
    try:
        decision = DecisionModel.find_by_id(decision_id)
        if not decision:
            return jsonify({"error": "Decision not found"}), 404
        if not _can_access_decision(decision):
            return jsonify({"error": "Forbidden"}), 403

        sys_info = SystemModel.find_by_id(decision.get("aiSystemId"))
        reasoning_steps = StepModel.find_by_decision(decision_id)
        bias_flags = BiasFlagModel.find_by_decisions([decision_id])
        ethics_raw = EthicsModel.find_by_decision(decision_id)

        # Populate rule info on ethics checks
        from models import governance_rule as GovModel
        ethics_checks = []
        for e in ethics_raw:
            ec = serialize_doc(e)
            rule = GovModel.collection().find_one({"_id": e.get("ruleId")})
            ec["rule"] = serialize_doc(rule) if rule else {"id": str(e.get("ruleId"))}
            ethics_checks.append(ec)

        doc = serialize_doc(decision)
        doc["aiSystem"] = serialize_doc(sys_info) if sys_info else None
        doc["reasoningTrace"] = serialize_docs(reasoning_steps)
        doc["biasFlags"] = serialize_docs(bias_flags)
        doc["ethicsChecks"] = ethics_checks

        return jsonify(doc)
    except Exception as e:
        print(f"Get decision error: {e}")
        return jsonify({"error": "Internal server error"}), 500


# 5. GET trace only
@bp.route("/<decision_id>/trace", methods=["GET"])
@login_required
def get_trace(decision_id):
    try:
        decision = DecisionModel.find_by_id(decision_id)
        if not decision:
            return jsonify({"error": "Decision not found"}), 404
        if not _can_access_decision(decision):
            return jsonify({"error": "Forbidden"}), 403
        steps = StepModel.find_by_decision(decision_id)
        return jsonify(serialize_docs(steps))
    except Exception:
        return jsonify({"error": "Internal server error"}), 500


# 6. PATCH flag decision
@bp.route("/<decision_id>/flag", methods=["PATCH"])
@login_required
@require_role(["ADMIN", "AUDITOR"])
def flag_decision(decision_id):
    try:
        try:
            ObjectId(decision_id)
        except Exception:
            return jsonify({"error": "Invalid decision ID"}), 400
        decision = DecisionModel.update_status(decision_id, "FLAGGED")
        if not decision:
            return jsonify({"error": "Decision not found"}), 404
        return jsonify(serialize_doc(decision))
    except Exception:
        return jsonify({"error": "Internal server error"}), 500
