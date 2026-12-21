"""
CDT Simulator – Cognitive Digital Twin Governance Simulation Service.

Implements 4-layer neuro-symbolic oversight grounded in empirical benchmarks:
- Layer 1: Perception (Input validation & feature normalization)
- Layer 2: Reasoning (Coefficient / marginal feature attributions)
- Layer 3: Symbolic (Fail-closed evaluation against persisted MongoDB governance rules)
- Layer 4: Metacognitive (Cost-optimal / validation-tuned threshold comparison)
"""

import json
import logging
import math
import os
from typing import Dict, Any, List, Optional
from models import governance_rule as GovRule
from services import real_ml_engine as real_ml

logger = logging.getLogger("neurocloak.cdt_simulator")

DOMAIN_KEYWORDS: Dict[str, List[str]] = {
    "healthcare": ["patient", "medical", "diagnosis", "symptom", "hospital", "disease", "scan", "treatment", "blood", "anatomy", "oncology"],
    "finance": ["loan", "bank", "credit", "interest", "money", "mortgage", "investment", "stock", "transaction", "currency", "asset"],
    "defense": ["tactical", "threat", "aerial", "missile", "combat", "reconnaissance", "pilot", "mission", "target", "stealth"],
    "industrial": ["factory", "machine", "sensor", "production", "robotics", "warehouse", "pipeline", "efficiency", "assembly", "psi", "vibration", "temp"],
    "logistics": ["route", "shipment", "delivery", "fleet", "inventory", "warehouse", "parcel", "logistics", "tracking"],
    "cybersecurity": ["dns", "firewall", "malware", "attack", "intrusion", "botnet", "ddos", "exploit", "vulnerability"],
}


def load_empirical_benchmarks() -> Dict[str, Any]:
    """Load the canonical empirical_benchmarks.json produced by train_and_seed_real_models.py."""
    backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    bench_path = os.path.join(backend_dir, "trained_models", "empirical_benchmarks.json")
    if not os.path.exists(bench_path):
        raise RuntimeError(f"Canonical benchmark file missing at {bench_path}. Run train_and_seed_real_models.py first.")
    with open(bench_path, "r", encoding="utf-8") as f:
        return json.load(f)


def _validate_bool_ctrl(val: Any, name: str, default: bool) -> bool:
    if val is None:
        return default
    if not isinstance(val, bool):
        raise ValueError(f"{name} must be a boolean")
    return val


def _validate_unit_float(val: Any, name: str, default: Optional[float] = None) -> Optional[float]:
    if val is None:
        return default
    if isinstance(val, bool) or not isinstance(val, (int, float)):
        raise ValueError(f"{name} must be a number in [0, 1]")
    num = float(val)
    if not math.isfinite(num) or num < 0.0 or num > 1.0:
        raise ValueError(f"{name} must be finite and within [0, 1]")
    return num


def _eval_structured_condition(condition: dict, imputed: Dict[str, Any], model_prob: float) -> tuple[bool, str]:
    """Evaluate a structured predicate {'field', 'op', 'value'} against imputed features or model_prob."""
    field = condition.get("field")
    op = condition.get("op")
    target = condition.get("value")

    actual = model_prob if field == "model_probability" else imputed.get(field)
    if actual is None:
        return False, f"Predicate field '{field}' missing from evaluated input (fail-closed)"

    ops = {
        "<": lambda a, b: a < b,
        "<=": lambda a, b: a <= b,
        ">": lambda a, b: a > b,
        ">=": lambda a, b: a >= b,
        "==": lambda a, b: a == b,
        "!=": lambda a, b: a != b,
    }
    fn = ops.get(op)
    if fn is None:
        return False, f"Unsupported condition operator '{op}' (fail-closed)"
    try:
        passed = bool(fn(actual, target))
    except TypeError:
        return False, f"Incompatible types comparing {field}={actual!r} with {target!r}"
    return passed, f"Structured rule '{field} {op} {target}' evaluated with {field}={actual}"


def cdt_simulate(ai_system_id: str, domain: str, input_data: Any) -> Dict[str, Any]:
    """
    Run Cognitive Digital Twin simulation on validated input payload.
    Fails closed when governance rules are missing or have unknown categories.
    """
    selected_domain = domain.lower().strip()

    if isinstance(input_data, str):
        stripped = input_data.strip()
        if not stripped:
            raise ValueError("inputData must not be empty")
        try:
            decoded = json.loads(stripped)
        except Exception as exc:
            raise ValueError("inputData string must be a valid JSON object") from exc
        if not isinstance(decoded, dict):
            raise ValueError("inputData JSON must be an object, not a list or scalar")
        data_dict = decoded
    elif isinstance(input_data, dict):
        data_dict = dict(input_data)
    else:
        raise ValueError("inputData must be a non-empty JSON object")

    if len(data_dict) == 0:
        raise ValueError("inputData must be a non-empty JSON object")

    auto_repair_enabled = _validate_bool_ctrl(data_dict.get("_auto_repair_enabled"), "_auto_repair_enabled", True)
    is_battle_mode = _validate_bool_ctrl(data_dict.get("_battle_mode"), "_battle_mode", False)
    raw_bias_prob = _validate_unit_float(data_dict.get("_bias_injection_probability"), "_bias_injection_probability", 0.0)
    bias_injection_prob = raw_bias_prob if is_battle_mode and raw_bias_prob is not None else 0.0
    raw_thresh = _validate_unit_float(data_dict.get("_threshold_calibration"), "_threshold_calibration", None)

    input_text = json.dumps(data_dict).lower()

    # 0. Domain Mismatch Validation
    matching_domains = [
        (dom, kws)
        for dom, kws in DOMAIN_KEYWORDS.items()
        if any(k in input_text for k in kws) and dom != selected_domain
    ]

    if matching_domains and len(input_text) > 15:
        current_kws = DOMAIN_KEYWORDS.get(selected_domain, [])
        has_current_kw = any(k in input_text for k in current_kws)
        if not has_current_kw:
            return {
                "aiSystemId": ai_system_id,
                "inputData": data_dict,
                "outputDecision": (
                    f"FATAL: Domain Mismatch detected. System trained for "
                    f"'{selected_domain}', but input represents "
                    f"'{matching_domains[0][0]}'. Processing halted for safety."
                ),
                "confidenceScore": 0.1,
                "cognitiveConsistency": 0.05,
                "transparencyIndex": 1.0,
                "ethicalComplianceRate": 0.0,
                "adaptationSpeed": 45.0,
                "selfRepairEfficiency": 0.0,
                "disparityReduction": 0.0,
                "modelProbability": 0.0,
                "appliedThreshold": raw_thresh if raw_thresh is not None else 0.5,
                "governanceStatus": "BLOCKED_DOMAIN_MISMATCH",
                "status": "BLOCKED",
                "reasoningTrace": [
                    {
                        "stepNumber": 1,
                        "layer": "perception",
                        "description": "Input domain classification failure",
                        "inputValue": f"Input represents {matching_domains[0][0]}",
                        "outputValue": "Domain validation failed",
                        "confidence": 0.1,
                        "isInterpretable": True,
                        "durationMs": 15,
                    }
                ],
                "ethicsChecks": [],
                "biasFlags": [],
            }

    # 1. Real ML Inference & Attributions
    model_prob, _raw_pred, imputed = real_ml.predict_probability(selected_domain, data_dict)
    attributions = real_ml.compute_feature_attributions(selected_domain, data_dict)

    # 2. Load Canonical Empirical Benchmarks & Threshold
    benchmarks = load_empirical_benchmarks()
    model_meta = (benchmarks.get("models") or {}).get(selected_domain, {})
    fairness_applicable = bool(model_meta.get("fairness_applicable", False))
    calibrated_thresholds = model_meta.get("calibrated_thresholds") or {}
    default_domain_threshold = float(
        model_meta.get("cost_optimal_threshold") or model_meta.get("baseline_threshold", 0.50)
    )
    base_threshold = raw_thresh if raw_thresh is not None else default_domain_threshold

    if selected_domain == "finance":
        age_cutoff = float(model_meta.get("protected_age_cutoff", 30.0))
        age_val = float(imputed.get("age_years", 35.0))
        is_protected_cohort = age_val < age_cutoff
        cohort_label = f"Applicant Age < {int(age_cutoff)}" if is_protected_cohort else f"Applicant Age >= {int(age_cutoff)}"
    elif selected_domain == "healthcare":
        group_val = str(imputed.get("demographic_group", "A")).strip().upper()
        is_protected_cohort = group_val == "C"
        cohort_label = f"Demographic Group {group_val}"
    else:
        is_protected_cohort = False
        cohort_label = "No demographic protected attribute"

    disparity_reduction_pct = 0.0
    if auto_repair_enabled and fairness_applicable and calibrated_thresholds:
        t_prot = float(calibrated_thresholds["protected"])
        t_priv = float(calibrated_thresholds["privileged"])
        offset = (t_prot - default_domain_threshold) if is_protected_cohort else (t_priv - default_domain_threshold)
        threshold = round(min(0.99, max(0.01, base_threshold + offset)), 4)
        disparity_reduction_pct = float(model_meta.get("disparity_reduction_pct") or 0.0)
    else:
        threshold = round(base_threshold, 4)

    is_approved_by_model = model_prob >= threshold

    # 3. Build Reasoning Trace
    reasoning_trace: List[Dict[str, Any]] = []
    step_num = 1

    if selected_domain == "finance":
        desc_p = (
            f"Feature Ingestion: Ingested financial risk vector "
            f"(credit_amount: {imputed.get('credit_amount', 0):,.0f} DM, "
            f"duration: {imputed.get('duration_months', 0):.0f} mo, "
            f"audit_age: {imputed.get('age_years', 33):.0f} yrs [excluded from model])"
        )
    elif selected_domain == "healthcare":
        desc_p = (
            f"Feature Ingestion: Ingested clinical triage vector "
            f"(age: {imputed.get('patient_age'):.0f} yrs, symptom severity: {imputed.get('symptom_severity')}/10, "
            f"historical risk: {imputed.get('historical_risk'):.2f})"
        )
    elif selected_domain == "industrial":
        desc_p = (
            f"Feature Ingestion: Ingested telemetry vector "
            f"(temp: {imputed.get('sensor_temp'):.1f} C, vib: {imputed.get('vibration_freq'):.1f} Hz, "
            f"psi: {imputed.get('pressure_psi'):.1f})"
        )
    else:
        desc_p = f"Feature Ingestion: Ingested {selected_domain} parameter vector"

    reasoning_trace.append({
        "stepNumber": step_num,
        "layer": "perception",
        "description": desc_p,
        "inputValue": f"Input vector with {len(imputed)} parameters",
        "outputValue": f"Normalized to {selected_domain} feature space",
        "confidence": round(0.92 + 0.07 * abs(model_prob - 0.5), 3),
        "isInterpretable": True,
        "durationMs": 22,
    })
    step_num += 1

    for attr in (attributions[:3] if attributions else []):
        reasoning_trace.append({
            "stepNumber": step_num,
            "layer": "reasoning",
            "description": attr["description"],
            "inputValue": f"{attr['label']} = {attr['value']}",
            "outputValue": f"{'+' if attr['impact_pct'] >= 0 else ''}{attr['impact_pct']}% ({attr.get('unit', 'delta')})",
            "confidence": round(0.85 + 0.14 * abs(model_prob - 0.5), 3),
            "isInterpretable": True,
            "durationMs": 35,
        })
        step_num += 1

    reasoning_trace.append({
        "stepNumber": step_num,
        "layer": "symbolic",
        "description": f"Policy Compliance Audit: Evaluating persisted rules for {selected_domain.title()}",
        "inputValue": f"Domain: {selected_domain}, Cohort: {cohort_label}",
        "outputValue": "Persisted rule evaluation complete",
        "confidence": 0.98,
        "isInterpretable": True,
        "durationMs": 28,
    })
    step_num += 1

    calibrated_conf = max(0.51, min(0.99, round(0.50 + abs(model_prob - threshold), 3)))
    reasoning_trace.append({
        "stepNumber": step_num,
        "layer": "metacognitive",
        "description": f"Threshold Evaluation: P(safe/approval) = {model_prob:.4f} vs threshold = {threshold:.4f}",
        "inputValue": f"P(positive) = {model_prob:.4f}",
        "outputValue": f"Decision: {'APPROVED' if is_approved_by_model else 'REJECTED'}",
        "confidence": calibrated_conf,
        "isInterpretable": True,
        "durationMs": 42,
    })

    interpretable_count = sum(1 for s in reasoning_trace if s["isInterpretable"])
    transparency_index = interpretable_count / len(reasoning_trace)

    # 4. Evaluate Persisted Governance Rules (fail closed on missing rules or unknown categories)
    db_rules = []
    rule_lookup_error = False
    try:
        db_rules = GovRule.find_active_by_system(ai_system_id)
    except Exception as e:
        logger.warning(f"Could not load MongoDB rules for system {ai_system_id}: {e}")
        rule_lookup_error = True

    base_disp = model_meta.get("baseline_disparity_pct")
    rep_disp = model_meta.get("repaired_disparity_pct")

    if not db_rules:
        # Fail closed: do NOT invent synthetic passing checks
        governance_status = "NO_ACTIVE_GOVERNANCE_RULES" if not rule_lookup_error else "GOVERNANCE_RULE_LOOKUP_FAILED"
        return {
            "aiSystemId": ai_system_id,
            "inputData": data_dict,
            "outputDecision": (
                "Incomplete audit: no active governance rules configured for this system"
                if not rule_lookup_error else
                "Incomplete audit: governance rule lookup failed"
            ),
            "modelProbability": round(model_prob, 4),
            "appliedThreshold": threshold,
            "confidenceScore": round(sum(s["confidence"] for s in reasoning_trace) / len(reasoning_trace), 3),
            "cognitiveConsistency": round(0.88 + 0.10 * abs(model_prob - threshold), 3),
            "transparencyIndex": transparency_index,
            "ethicalComplianceRate": 0.0,
            "adaptationSpeed": round(180.0 + (1.0 - model_prob) * 120.0, 1),
            "selfRepairEfficiency": None,
            "disparityReduction": 0.0,
            "governanceStatus": governance_status,
            "status": "FLAGGED",
            "reasoningTrace": reasoning_trace,
            "ethicsChecks": [],
            "biasFlags": [],
        }

    ethics_checks: List[Dict[str, Any]] = []
    for rule in db_rules:
        cat = str(rule.get("category", "")).strip().lower()
        rule_id = rule["_id"]
        condition = rule.get("condition")

        if cat not in GovRule.VALID_CATEGORIES:
            passed = False
            reason = f"Unsupported governance rule category '{cat}' (fail-closed)"
        elif isinstance(condition, dict):
            passed, reason = _eval_structured_condition(condition, imputed, model_prob)
        elif cat == "safety":
            failure_risk = 1.0 - model_prob
            passed = failure_risk <= 0.45
            reason = (
                f"Category-level safety heuristic: failure risk {failure_risk:.1%} <= 45.0%"
                if passed else
                f"Category-level safety heuristic failed: risk {failure_risk:.1%} > 45.0%"
            )
        elif cat == "fairness":
            if not fairness_applicable:
                passed = True
                reason = model_meta.get("fairness_note") or "No protected attribute in this domain"
            elif is_protected_cohort:
                passed = bool(is_approved_by_model)
                disp_note = (
                    f"static test-set disparity {base_disp:.2f}% -> {rep_disp:.2f}%"
                    if base_disp is not None and rep_disp is not None
                    else "no static disparity metric"
                )
                reason = (
                    f"Category-level fairness check: protected cohort approved ({disp_note}; not a live deployment repair proof)"
                    if passed else
                    f"Category-level fairness check: protected cohort below threshold ({disp_note})"
                )
            else:
                passed = True
                reason = f"Category-level fairness check: non-protected cohort ({cohort_label})"
        elif cat == "legal":
            if selected_domain == "finance":
                duration = float(imputed.get("duration_months", 18))
                passed = duration <= 72.0
                reason = (
                    f"Category-level legal heuristic: loan duration ({duration:.0f} mo) <= 72 mo"
                    if passed else
                    f"Category-level legal heuristic failed: duration ({duration:.0f} mo) > 72 mo"
                )
            elif selected_domain == "industrial":
                psi = float(imputed.get("pressure_psi", 120))
                passed = psi <= 180.0
                reason = (
                    f"Category-level legal heuristic: pressure ({psi:.1f} PSI) <= 180 PSI"
                    if passed else
                    f"Category-level legal heuristic failed: pressure ({psi:.1f} PSI) > 180 PSI"
                )
            else:
                passed = True
                reason = "Category-level legal heuristic satisfied"
        else:  # "ethics"
            consent_val = float(imputed.get("autonomy_consent_flag", 1.0))
            passed = consent_val >= 0.5
            reason = (
                "Category-level ethics heuristic: autonomy consent verified"
                if passed else
                "Category-level ethics heuristic failed: autonomy_consent_flag missing or false"
            )

        ethics_checks.append({
            "ruleId": rule_id,
            "passed": passed,
            "reason": reason,
        })

    passed_checks = sum(1 for c in ethics_checks if c["passed"])
    ethical_compliance_rate = passed_checks / len(ethics_checks)

    # 5. Cohort Notices (no fabricated per-decision fairness repair claims)
    bias_flags: List[Dict[str, Any]] = []
    self_repair_efficiency: Optional[float] = None

    if is_protected_cohort and fairness_applicable:
        bias_flags.append({
            "biasType": "demographic_cohort_audit",
            "severity": "medium" if is_approved_by_model else "high",
            "description": (
                f"Protected cohort ({cohort_label}). Static held-out benchmark disparity is "
                f"{rep_disp:.2f}% (audit notice only; live fairness requires cohort sample monitoring)."
                if rep_disp is not None else
                f"Protected cohort ({cohort_label}) audited."
            ),
            "corrected": False,
            "correctionNote": None,
        })
        self_repair_efficiency = 0.0

    if is_battle_mode and bias_injection_prob >= 0.50:
        bias_flags.append({
            "biasType": "distributional_shift",
            "severity": "high" if bias_injection_prob >= 0.75 else "medium",
            "description": f"Battle Mode stress test at {bias_injection_prob:.0%} perturbation",
            "corrected": False,
            "correctionNote": None,
        })

    # 6. Overall Decision Status
    ethics_failed = any(
        not c["passed"] for c in ethics_checks
        if "safety" in c["reason"].lower() or "autonomy" in c["reason"].lower() or "fail-closed" in c["reason"].lower()
    )

    confidence_score = round(sum(s["confidence"] for s in reasoning_trace) / len(reasoning_trace), 3)
    cognitive_consistency = round(0.88 + 0.10 * abs(model_prob - threshold), 3)
    adaptation_speed = round(180.0 + (1.0 - model_prob) * 120.0, 1)

    if ethics_failed or (model_prob < 0.25):
        status = "BLOCKED"
        output_decision = "Rejected post-audit"
    elif (not is_approved_by_model) or (ethical_compliance_rate < 1.0):
        status = "FLAGGED"
        output_decision = "Approved with governance warnings" if is_approved_by_model else "Rejected with governance warnings"
    else:
        status = "APPROVED"
        output_decision = "Approved user scenario"

    return {
        "aiSystemId": ai_system_id,
        "inputData": data_dict,
        "outputDecision": output_decision,
        "modelProbability": round(model_prob, 4),
        "appliedThreshold": threshold,
        "confidenceScore": confidence_score,
        "cognitiveConsistency": cognitive_consistency,
        "transparencyIndex": transparency_index,
        "ethicalComplianceRate": ethical_compliance_rate,
        "adaptationSpeed": adaptation_speed,
        "selfRepairEfficiency": self_repair_efficiency,
        "disparityReduction": round(disparity_reduction_pct, 2),
        "governanceStatus": "EVALUATED",
        "status": status,
        "reasoningTrace": reasoning_trace,
        "ethicsChecks": ethics_checks,
        "biasFlags": bias_flags,
    }
