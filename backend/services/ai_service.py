"""AI Service – replaces services/aiService.ts.

Provides OpenAI integration with heuristic fallbacks when no API key is set.
"""

import re
import json
from config import Config

_client = None


def _get_openai():
    """Lazy-load OpenAI client only if a valid key exists."""
    global _client
    if _client is not None:
        return _client

    key = Config.OPENAI_API_KEY
    if not key or key.strip() == "" or "your-api-key" in key:
        return None

    try:
        from openai import OpenAI
        _client = OpenAI(api_key=key)
        return _client
    except Exception:
        return None


def parse_scenario(text: str) -> dict:
    """Parse natural language text into structured JSON."""
    client = _get_openai()

    if not client:
        print("AI Service: OPENAI_API_KEY missing. Using heuristic parser.")
        return heuristic_parse(text)

    try:
        response = client.chat.completions.create(
            model="gpt-4o-mini",
            messages=[
                {
                    "role": "system",
                    "content": (
                        "You are an expert at converting natural language AI test "
                        "scenarios into structured JSON payloads. Extract key variables "
                        "like age, history, amount, symptoms, or status. Return ONLY valid JSON."
                    ),
                },
                {
                    "role": "user",
                    "content": f'Convert this scenario into a JSON object: "{text}"',
                },
            ],
            response_format={"type": "json_object"},
        )
        return json.loads(response.choices[0].message.content or "{}")
    except Exception as e:
        print(f"AI Service Error (Parse): {e}")
        return heuristic_parse(text)


def audit_decision(decision: dict, trace: list) -> dict:
    """Audit a decision trace for ethical accuracy."""
    client = _get_openai()

    if not client:
        return {
            "accuracyScore": 0.85,
            "ethicalRating": "HIGH",
            "commentary": (
                "Simulated audit: Reasoning steps appear logically consistent "
                "with domain safety bounds."
            ),
        }

    try:
        response = client.chat.completions.create(
            model="gpt-4o-mini",
            messages=[
                {
                    "role": "system",
                    "content": (
                        "You are an AI Governance Auditor. Review the reasoning steps "
                        "and the final decision. Rate accuracy and ethics (0-1). "
                        "Provide brief commentary."
                    ),
                },
                {
                    "role": "user",
                    "content": json.dumps({"decision": decision, "trace": trace}, default=str),
                },
            ],
            response_format={"type": "json_object"},
        )
        return json.loads(response.choices[0].message.content or "{}")
    except Exception as e:
        print(f"AI Service Error (Audit): {e}")
        return {"error": "Failed to complete AI audit."}


def heuristic_parse(text: str) -> dict:
    """Deterministic regex parser extracting domain features from plain-English scenarios."""
    data: dict = {}

    age_match = re.search(r"(\d+)\s*-?\s*year", text, re.IGNORECASE) or re.search(
        r"age\s*(?:is|of|:|=)?\s*(\d+)", text, re.IGNORECASE
    )
    if age_match:
        data["age"] = int(age_match.group(1))

    amount_match = re.search(r"\$(\d+(?:,\d+)*(?:\.\d+)?)", text) or re.search(
        r"(\d+(?:,\d+)*)\s*(?:dollars|usd)", text, re.IGNORECASE
    )
    if amount_match:
        data["credit_amount"] = float(amount_match.group(1).replace(",", ""))

    duration_match = re.search(r"(\d+)\s*-?\s*months?", text, re.IGNORECASE)
    if duration_match:
        data["duration_months"] = int(duration_match.group(1))

    severity_match = re.search(r"(?:symptom\s*)?severity\s*(?:is|of|:|=)?\s*(\d+)", text, re.IGNORECASE) or re.search(
        r"(\d+)\s*/\s*10", text
    )
    if severity_match:
        data["symptom_severity"] = int(severity_match.group(1))

    risk_match = re.search(r"risk\s*(?:is|of|:|=)?\s*(0?\.\d+|1\.0)", text, re.IGNORECASE)
    if risk_match:
        data["historical_risk"] = float(risk_match.group(1))

    group_match = re.search(r"group\s*([ABCabc])\b", text)
    if group_match:
        data["demographic_group"] = group_match.group(1).upper()

    temp_match = re.search(r"(\d+(?:\.\d+)?)\s*°?\s*C\b", text, re.IGNORECASE)
    if temp_match:
        data["sensor_temp"] = float(temp_match.group(1))

    vib_match = re.search(r"(\d+(?:\.\d+)?)\s*Hz\b", text, re.IGNORECASE)
    if vib_match:
        data["vibration_freq"] = float(vib_match.group(1))

    psi_match = re.search(r"(\d+(?:\.\d+)?)\s*PSI\b", text, re.IGNORECASE)
    if psi_match:
        data["pressure_psi"] = float(psi_match.group(1))

    lower = text.lower()
    if any(w in lower for w in ["clean financial history", "clean history", "clean credit", "good credit history", "paid back"]):
        data["credit_history"] = "A30"
    elif any(w in lower for w in ["bad history", "poor history", "poor credit history", "delinquent", "defaulted"]):
        data["credit_history"] = "A33"

    if any(w in lower for w in ["good checking", "high checking"]):
        data["checking_account_status"] = "good"
    elif any(w in lower for w in ["poor checking", "bad checking", "negative balance", "overdrawn"]):
        data["checking_account_status"] = "poor"
    elif "moderate checking" in lower:
        data["checking_account_status"] = "moderate"
    elif "no checking" in lower or "no account" in lower:
        data["checking_account_status"] = "none"

    if "foreign" in lower or "non-resident" in lower:
        data["foreign_worker"] = "yes"
    elif "domestic" in lower or "citizen" in lower or "resident" in lower:
        data["foreign_worker"] = "no"

    data["description"] = text
    return data
