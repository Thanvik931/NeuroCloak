"""Gemini Governance Agent Service – strictly tenant-scoped conversational audit tools."""

import os
import re
import json
import logging
from typing import Optional, List, Dict, Any
from datetime import datetime
from bson import ObjectId

from config import Config
from lib.mongodb import get_db

logger = logging.getLogger(__name__)

GEMINI_PRIMARY_MODEL = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")

SYSTEM_INSTRUCTION = """You are the NeuroCloak AI Governance Assistant.
You have read-only tool access scoped to the requesting user's authorized AI systems, decisions, rules, and anomaly alerts.
Never invent metrics or access records outside tool outputs. Present concise, factual markdown summaries.
"""


def _is_privileged(role: str) -> bool:
    return str(role or "").upper() in ("ADMIN", "AUDITOR")


def tool_get_ai_systems(status: str = "all") -> List[Dict[str, Any]]:
    """Retrieve registered AI systems (non-sensitive model catalog)."""
    try:
        col = get_db()["aisystems"]
        query: Dict[str, Any] = {}
        if status.lower() in ("active", "true"):
            query["isActive"] = True
        elif status.lower() in ("inactive", "false"):
            query["isActive"] = False

        systems = []
        for doc in col.find(query).sort("createdAt", -1):
            systems.append({
                "id": str(doc.get("_id", "")),
                "name": doc.get("name", "Unknown System"),
                "domain": doc.get("domain", "general"),
                "description": doc.get("description", ""),
                "isActive": bool(doc.get("isActive", True)),
                "accuracy": round(float(doc.get("accuracy", 0.0)), 2),
                "precision": round(float(doc.get("precision", 0.0)), 2),
                "recall": round(float(doc.get("recall", 0.0)), 2),
                "fairnessScore": round(float(doc.get("fairnessScore", 0.0)), 2),
                "trainingDatasetSize": int(doc.get("trainingDatasetSize", 0)),
            })
        return systems
    except Exception as e:
        logger.error(f"tool_get_ai_systems error: {e}")
        return []


def tool_get_recent_decisions(
    limit: int = 5,
    system_id: str = "",
    status: str = "",
    user_id: Optional[str] = None,
    role: str = "VIEWER",
) -> List[Dict[str, Any]]:
    """Retrieve recent decisions strictly scoped to the caller's user_id unless ADMIN/AUDITOR."""
    try:
        db = get_db()
        col = db["decisions"]
        limit = max(1, min(int(limit), 20))
        query: Dict[str, Any] = {}

        if not _is_privileged(role):
            if not user_id:
                return []
            query["userId"] = str(user_id)

        if system_id:
            try:
                query["aiSystemId"] = ObjectId(system_id)
            except Exception:
                sys_doc = db["aisystems"].find_one({"name": re.compile(re.escape(system_id), re.IGNORECASE)})
                if sys_doc:
                    query["aiSystemId"] = sys_doc["_id"]

        if status:
            query["status"] = status.upper()

        system_names: Dict[str, str] = {}
        for s in db["aisystems"].find({}):
            system_names[str(s["_id"])] = s.get("name", "Unknown System")

        decisions = []
        for doc in col.find(query).sort("createdAt", -1).limit(limit):
            sys_id_str = str(doc.get("aiSystemId", ""))
            created_at = doc.get("createdAt")
            created_str = (
                created_at.strftime("%Y-%m-%d %H:%M:%S UTC")
                if isinstance(created_at, datetime)
                else str(created_at)
            )
            decisions.append({
                "decisionId": str(doc.get("_id", "")),
                "systemId": sys_id_str,
                "systemName": system_names.get(sys_id_str, "AI System"),
                "outputDecision": doc.get("outputDecision", "UNKNOWN"),
                "confidenceScore": round(float(doc.get("confidenceScore", 0.0)), 4),
                "transparencyIndex": round(float(doc.get("transparencyIndex", 0.0)), 4),
                "ethicalComplianceRate": round(float(doc.get("ethicalComplianceRate", 0.0)), 4),
                "disparityReduction": round(float(doc.get("disparityReduction", 0.0)), 2),
                "selfRepairEfficiency": (
                    round(float(doc.get("selfRepairEfficiency", 0.0)), 4)
                    if doc.get("selfRepairEfficiency") is not None
                    else None
                ),
                "status": doc.get("status", "PENDING"),
                "createdAt": created_str,
            })
        return decisions
    except Exception as e:
        logger.error(f"tool_get_recent_decisions error: {e}")
        return []


def tool_get_decision_trace(
    decision_id: str,
    user_id: Optional[str] = None,
    role: str = "VIEWER",
) -> Dict[str, Any]:
    """Retrieve full audit trace for a specific decision ID, enforcing tenant ownership."""
    try:
        if not decision_id or not isinstance(decision_id, str):
            return {"error": "A valid 24-character decisionId is required."}
        try:
            target_oid = ObjectId(decision_id.strip())
        except Exception:
            return {"error": f"Invalid decision ID '{decision_id}'."}

        db = get_db()
        doc = db["decisions"].find_one({"_id": target_oid})
        if not doc:
            return {"error": f"Decision '{decision_id}' not found."}

        if not _is_privileged(role) and str(doc.get("userId")) != str(user_id):
            return {"error": "Forbidden: you do not have permission to view this decision."}

        actual_id = doc["_id"]
        sys_id = doc.get("aiSystemId")
        sys_doc = db["aisystems"].find_one({"_id": sys_id}) if sys_id else None

        steps = []
        for s in db["reasoningsteps"].find({"decisionId": actual_id}).sort("stepNumber", 1):
            steps.append({
                "stepNumber": s.get("stepNumber", 1),
                "layer": s.get("layer", "Unknown Layer"),
                "description": s.get("description", ""),
                "inputValue": str(s.get("inputValue", "")),
                "outputValue": str(s.get("outputValue", "")),
                "confidence": round(float(s.get("confidence", 0.0)), 4),
                "durationMs": s.get("durationMs", 0),
            })

        flags = []
        for f in db["biasflags"].find({"decisionId": actual_id}):
            flags.append({
                "biasType": f.get("biasType", "unknown"),
                "severity": f.get("severity", "medium"),
                "description": f.get("description", ""),
                "corrected": bool(f.get("corrected", False)),
                "correctionNote": f.get("correctionNote"),
            })

        ethics = []
        for e in db["ethicschecks"].find({"decisionId": actual_id}):
            rule_doc = db["governancerules"].find_one({"_id": e.get("ruleId")}) if e.get("ruleId") else None
            ethics.append({
                "ruleId": str(e.get("ruleId", "")),
                "ruleName": rule_doc.get("name", "Governance Rule") if rule_doc else "Governance Rule",
                "category": rule_doc.get("category", "general") if rule_doc else "general",
                "passed": bool(e.get("passed", True)),
                "reason": e.get("reason", ""),
            })

        return {
            "decisionId": str(actual_id),
            "systemId": str(sys_id) if sys_id else "",
            "systemName": sys_doc.get("name", "Unknown System") if sys_doc else "Unknown System",
            "domain": sys_doc.get("domain", "general") if sys_doc else "general",
            "inputData": doc.get("inputData", {}),
            "outputDecision": doc.get("outputDecision", "UNKNOWN"),
            "confidenceScore": round(float(doc.get("confidenceScore", 0.0)), 4),
            "transparencyIndex": round(float(doc.get("transparencyIndex", 0.0)), 4),
            "ethicalComplianceRate": round(float(doc.get("ethicalComplianceRate", 0.0)), 4),
            "disparityReduction": round(float(doc.get("disparityReduction", 0.0)), 2),
            "selfRepairEfficiency": (
                round(float(doc.get("selfRepairEfficiency", 0.0)), 4)
                if doc.get("selfRepairEfficiency") is not None
                else None
            ),
            "status": doc.get("status", "PENDING"),
            "reasoningSteps": steps,
            "biasFlags": flags,
            "ethicsChecks": ethics,
            "createdAt": str(doc.get("createdAt", "")),
        }
    except Exception as e:
        logger.error(f"tool_get_decision_trace error: {e}")
        return {"error": "Failed to retrieve decision trace."}


def tool_get_active_governance_rules(category: str = "") -> List[Dict[str, Any]]:
    """Retrieve active governance policy rules."""
    try:
        col = get_db()["governancerules"]
        query: Dict[str, Any] = {"isActive": True}
        if category:
            query["category"] = category.lower()

        rules = []
        for doc in col.find(query).limit(20):
            rules.append({
                "id": str(doc.get("_id", "")),
                "name": doc.get("name", "Standard Rule"),
                "category": doc.get("category", "general"),
                "description": doc.get("description", ""),
                "isActive": bool(doc.get("isActive", True)),
            })
        return rules
    except Exception as e:
        logger.error(f"tool_get_active_governance_rules error: {e}")
        return []


def tool_get_unresolved_anomalies(
    limit: int = 5,
    user_id: Optional[str] = None,
    role: str = "VIEWER",
) -> List[Dict[str, Any]]:
    """Retrieve open anomaly alerts scoped to decisions the caller owns unless ADMIN/AUDITOR."""
    try:
        db = get_db()
        col = db["anomalyalerts"]
        limit = max(1, min(int(limit), 20))
        is_priv = _is_privileged(role)
        owned_ids = None
        if not is_priv:
            if not user_id:
                return []
            owned_ids = {d["_id"] for d in db["decisions"].find({"userId": str(user_id)})}

        alerts = []
        for doc in col.find({"resolved": False}).sort("createdAt", -1):
            if owned_ids is not None and doc.get("decisionId") not in owned_ids:
                continue
            alerts.append({
                "id": str(doc.get("_id", "")),
                "systemId": str(doc.get("aiSystemId", "")),
                "type": doc.get("type", "UNKNOWN_ANOMALY"),
                "message": doc.get("message", "No description provided"),
                "severity": doc.get("severity", "MEDIUM"),
                "createdAt": str(doc.get("createdAt", "")),
            })
            if len(alerts) >= limit:
                break
        return alerts
    except Exception as e:
        logger.error(f"tool_get_unresolved_anomalies error: {e}")
        return []


def _build_scoped_tools(user_id: Optional[str], role: str) -> list:
    """Create request-scoped tool wrappers binding the authenticated caller's identity."""
    def get_ai_systems(status: str = "all") -> List[Dict[str, Any]]:
        return tool_get_ai_systems(status=status)

    def get_recent_decisions(limit: int = 5, system_id: str = "", status: str = "") -> List[Dict[str, Any]]:
        return tool_get_recent_decisions(
            limit=limit, system_id=system_id, status=status, user_id=user_id, role=role
        )

    def get_decision_trace(decision_id: str) -> Dict[str, Any]:
        return tool_get_decision_trace(decision_id=decision_id, user_id=user_id, role=role)

    def get_active_governance_rules(category: str = "") -> List[Dict[str, Any]]:
        return tool_get_active_governance_rules(category=category)

    def get_unresolved_anomalies(limit: int = 5) -> List[Dict[str, Any]]:
        return tool_get_unresolved_anomalies(limit=limit, user_id=user_id, role=role)

    return [
        get_ai_systems,
        get_recent_decisions,
        get_decision_trace,
        get_active_governance_rules,
        get_unresolved_anomalies,
    ]


def _extract_object_id(text: str) -> Optional[str]:
    match = re.search(r"\b[0-9a-fA-F]{24}\b", text)
    return match.group(0) if match else None


def _deterministic_governance_fallback(
    message: str,
    history: Optional[List[Dict[str, Any]]] = None,
    user_id: Optional[str] = None,
    role: str = "VIEWER",
) -> str:
    query = (message or "").strip().lower()
    oid = _extract_object_id(message or "")

    # 1. Explicit decision trace lookup by 24-hex ObjectId
    if oid:
        trace = tool_get_decision_trace(oid, user_id=user_id, role=role)
        if "error" in trace:
            return f"**Decision Lookup Notice:** {trace['error']}"

        steps = trace.get("reasoningSteps", [])
        bias_flags = trace.get("biasFlags", [])
        disparity_red = trace.get("disparityReduction", 0.0)
        self_repair = trace.get("selfRepairEfficiency")

        steps_table_rows = [
            f"| L{s['stepNumber']}: {s['layer']} | {s['description']} | `{s['confidence'] * 100:.1f}%` |"
            for s in steps
        ]
        steps_table = (
            "| Layer | Operation | Confidence |\n"
            "| :--- | :--- | :--- |\n"
            + ("\n".join(steps_table_rows) if steps_table_rows else "| - | No steps recorded | - |")
        )
        disparity_sign = "+" if disparity_red >= 0 else ""

        return f"""### Decision Audit Trace
**Decision ID:** `{trace['decisionId']}`  
**Model:** **{trace['systemName']}** (`{trace['domain']}`)  
**Status:** `{trace['status']}` | **Outcome:** `{trace['outputDecision']}`

- **Confidence:** {trace['confidenceScore'] * 100:.2f}%
- **Rule Compliance:** {trace['ethicalComplianceRate'] * 100:.2f}%
- **Static Benchmark Disparity Change:** {disparity_sign}{disparity_red:.2f}%
- **Active Cohort Flags:** {len(bias_flags)}
- **Self-Repair Score:** {f'{self_repair * 100:.2f}%' if self_repair is not None else 'N/A'}

{steps_table}
"""

    # 2. Recent decisions list (scoped to caller)
    if any(kw in query for kw in ["decision", "decisions", "recent", "latest", "trace", "audit"]):
        recent = tool_get_recent_decisions(limit=5, user_id=user_id, role=role)
        if not recent:
            return "No accessible decisions found for your account."
        rows = [
            f"| `{d['decisionId']}` | {d['systemName']} | `{d['status']}` | {d['outputDecision']} | {d['ethicalComplianceRate'] * 100:.0f}% |"
            for d in recent
        ]
        return (
            "### Recent Accessible Decisions\n"
            "| Decision ID | Model | Status | Outcome | Compliance |\n"
            "| :--- | :--- | :--- | :--- | :--- |\n"
            + "\n".join(rows)
            + "\n\nProvide a 24-character decision ID to inspect its full trace."
        )

    # 3. AI Systems catalog
    if any(kw in query for kw in ["system", "systems", "model", "models", "accuracy", "performance"]):
        systems = tool_get_ai_systems()
        if not systems:
            return "No AI systems are currently registered in the database."
        rows = [
            f"| **{s['name']}** | `{s['domain']}` | **{s['accuracy']}%** | {s['precision']}% | {s['recall']}% |"
            for s in systems
        ]
        return (
            "### Registered AI Models\n"
            "| Model Name | Domain | Accuracy | Precision | Recall |\n"
            "| :--- | :--- | :--- | :--- | :--- |\n"
            + "\n".join(rows)
        )

    # 4. Governance Rules
    if any(kw in query for kw in ["rule", "rules", "policy", "policies", "compliance", "ethics"]):
        rules = tool_get_active_governance_rules()
        if not rules:
            return "No active governance rules are currently stored in the database."
        rule_items = "\n".join(
            f"- **{r['name']}** (`{r['category'].upper()}`): {r['description']}"
            for r in rules
        )
        return f"### Active Governance Rules\n{rule_items}"

    # 5. Anomaly Alerts (scoped to caller)
    if any(kw in query for kw in ["anomaly", "anomalies", "alert", "alerts", "violation"]):
        alerts = tool_get_unresolved_anomalies(user_id=user_id, role=role)
        if not alerts:
            return "Zero unresolved anomaly alerts found for your accessible decisions."
        items = "\n".join(f"- [{a['severity']}] **{a['type']}**: {a['message']}" for a in alerts)
        return f"### Open Anomaly Alerts ({len(alerts)})\n{items}"

    # 6. Scoped overview
    systems = tool_get_ai_systems()
    recent = tool_get_recent_decisions(limit=3, user_id=user_id, role=role)
    alerts = tool_get_unresolved_anomalies(limit=5, user_id=user_id, role=role)

    return f"""### NeuroCloak Audit Assistant
- **Registered Models:** {len(systems)}
- **Your Recent Accessible Decisions:** {len(recent)}
- **Accessible Open Alerts:** {len(alerts)}

Ask about registered models, your recent decisions, active governance rules, or paste a 24-character decision ID to inspect its trace.
"""


def query_governance_officer(
    message: str,
    history: Optional[List[Dict[str, Any]]] = None,
    user_id: Optional[str] = None,
    role: str = "VIEWER",
) -> Dict[str, Any]:
    """Query the governance assistant using strictly scoped tools."""
    api_key = Config.GEMINI_API_KEY
    if not api_key:
        return {
            "response": _deterministic_governance_fallback(message, history, user_id=user_id, role=role),
            "engine": "grounded_fallback",
        }

    try:
        from google import genai
        from google.genai import types

        client = genai.Client(api_key=api_key)
        scoped_tools = _build_scoped_tools(user_id=user_id, role=role)
        config = types.GenerateContentConfig(
            system_instruction=SYSTEM_INSTRUCTION,
            temperature=0.2,
            tools=scoped_tools,
        )

        formatted_history: List[types.Content] = []
        if history:
            for item in history:
                item_role = "user" if item.get("role") == "user" else "model"
                text_part = item.get("content") or item.get("text") or ""
                if text_part:
                    formatted_history.append(
                        types.Content(
                            role=item_role,
                            parts=[types.Part.from_text(text=text_part)],
                        )
                    )

        chat = client.chats.create(
            model=GEMINI_PRIMARY_MODEL,
            config=config,
            history=formatted_history if formatted_history else None,
        )
        response = chat.send_message(message)
        response_text = response.text or ""

        if not response_text.strip():
            response_text = _deterministic_governance_fallback(message, history, user_id=user_id, role=role)

        return {"response": response_text, "engine": "gemini"}
    except Exception as e:
        logger.warning(f"Gemini API invocation encountered error ({e}). Falling back gracefully.")
        return {
            "response": _deterministic_governance_fallback(message, history, user_id=user_id, role=role),
            "engine": "grounded_fallback",
        }


def explain_decision_trace(
    decision_id: str,
    user_id: Optional[str] = None,
    role: str = "ADMIN",
) -> Dict[str, Any]:
    """Generate a governance explanation for a specific decision ID, enforcing caller scope."""
    trace_data = tool_get_decision_trace(decision_id, user_id=user_id, role=role)
    if "error" in trace_data:
        return {
            "decision_id": decision_id,
            "explanation": f"**Decision Audit Error:** {trace_data['error']}",
            "trace": {},
            "verified": False,
        }

    api_key = Config.GEMINI_API_KEY
    if api_key:
        try:
            from google import genai
            from google.genai import types

            client = genai.Client(api_key=api_key)
            prompt = (
                "Analyze this decision audit trace factually without inventing metrics:\n"
                f"{json.dumps(trace_data, default=str)}"
            )
            response = client.models.generate_content(
                model=GEMINI_PRIMARY_MODEL,
                contents=prompt,
                config=types.GenerateContentConfig(
                    system_instruction=SYSTEM_INSTRUCTION,
                    temperature=0.2,
                ),
            )
            if response.text and response.text.strip():
                return {
                    "decision_id": decision_id,
                    "explanation": response.text.strip(),
                    "trace": trace_data,
                    "verified": True,
                }
        except Exception as e:
            logger.warning(f"Gemini explain_decision_trace API call failed ({e}). Using deterministic synthesis.")

    explanation = _deterministic_governance_fallback(decision_id, user_id=user_id, role=role)
    return {
        "decision_id": decision_id,
        "explanation": explanation,
        "trace": trace_data,
        "verified": True,
    }
