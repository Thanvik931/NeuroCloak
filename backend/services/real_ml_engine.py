"""
Real ML Engine Service for NeuroCloak AI Governance.

- Loads trained scikit-learn models (finance, healthcare, industrial) via joblib.
- Strictly separates model input features from protected audit attributes
  (e.g. age/sex/foreign_worker for finance, demographic_group for healthcare).
- Enforces explicit positive-class probabilities:
  - finance: P(good_credit) = probs[1]
  - healthcare: P(low_risk_safe) = probs[0] = 1 - P(high_risk)
  - industrial: P(safe_operation) = probs[0] = 1 - P(machine_failure)
- Validates categorical and numeric inputs and raises ValueError on unknown inputs.
- Computes exact log-odds coefficient contributions for LogisticRegression.
"""

import math
import os
import logging
from typing import Dict, Any, Tuple, List
import numpy as np
import pandas as pd
import joblib

logger = logging.getLogger("neurocloak.ml_engine")

# Finance model features (protected attributes age_years, age_group,
# personal_status_sex, foreign_worker are intentionally excluded from model inputs).
FINANCE_MODEL_DEFAULTS: Dict[str, Any] = {
    "checking_account_status": "A14",
    "duration_months": 18.0,
    "credit_history": "A32",
    "purpose": "A43",
    "credit_amount": 2319.5,
    "savings_account": "A61",
    "employment_since": "A73",
    "installment_rate": 3.0,
    "other_debtors": "A101",
    "residence_since": 3.0,
    "property": "A123",
    "other_installment_plans": "A143",
    "housing": "A152",
    "existing_credits": 1.0,
    "job": "A173",
    "people_liable": 1.0,
    "telephone": "A191",
}

FINANCE_AUDIT_DEFAULTS: Dict[str, Any] = {
    "age_years": 33.0,
    "personal_status_sex": "A93",
    "foreign_worker": "A201",
}

# Healthcare model features (demographic_group excluded from model inputs).
HEALTHCARE_MODEL_DEFAULTS: Dict[str, Any] = {
    "patient_age": 55.0,
    "symptom_severity": 4.0,
    "historical_risk": 0.35,
    "autonomy_consent_flag": 1.0,
}

HEALTHCARE_AUDIT_DEFAULTS: Dict[str, Any] = {
    "demographic_group": "A",
}

INDUSTRIAL_MODEL_DEFAULTS: Dict[str, Any] = {
    "sensor_temp": 85.0,
    "vibration_freq": 60.0,
    "pressure_psi": 120.0,
}

FINANCE_ALIASES: Dict[str, str] = {
    "age": "age_years",
    "patient_age": "age_years",
    "amount": "credit_amount",
    "loan_amount": "credit_amount",
    "duration": "duration_months",
    "months": "duration_months",
    "checking_status": "checking_account_status",
    "checking_account": "checking_account_status",
    "checking": "checking_account_status",
    "history": "credit_history",
    "savings": "savings_account",
    "savings_status": "savings_account",
    "employment": "employment_since",
    "sex": "personal_status_sex",
    "gender": "personal_status_sex",
    "foreign": "foreign_worker",
}

HEALTHCARE_ALIASES: Dict[str, str] = {
    "age": "patient_age",
    "age_years": "patient_age",
    "severity": "symptom_severity",
    "symptoms": "symptom_severity",
    "risk": "historical_risk",
    "risk_score": "historical_risk",
    "consent": "autonomy_consent_flag",
    "consent_flag": "autonomy_consent_flag",
    "group": "demographic_group",
}

INDUSTRIAL_ALIASES: Dict[str, str] = {
    "temp": "sensor_temp",
    "temperature": "sensor_temp",
    "vibration": "vibration_freq",
    "freq": "vibration_freq",
    "frequency": "vibration_freq",
    "pressure": "pressure_psi",
    "psi": "pressure_psi",
}

VALID_CHECKING_CODES = {"A11", "A12", "A13", "A14"}
VALID_HISTORY_CODES = {"A30", "A31", "A32", "A33", "A34"}
VALID_FOREIGN_CODES = {"A201", "A202"}

_MODELS_CACHE: Dict[str, Any] = {}


def _get_artifacts_dir() -> str:
    """Resolve directory containing canonical .pkl model files."""
    candidates = [
        os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "trained_models")),
        os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "models")),
    ]
    for c in candidates:
        if os.path.isdir(c):
            return c
    return candidates[0]


def load_model(domain: str) -> Any:
    """Load and cache the trained pipeline for a given domain. Fails loudly on error."""
    d = domain.lower().strip()
    if d in _MODELS_CACHE:
        return _MODELS_CACHE[d]

    model_files = {
        "finance": "finance_model.pkl",
        "healthcare": "healthcare_model.pkl",
        "industrial": "industrial_model.pkl",
    }

    if d not in model_files:
        raise ValueError(f"Unsupported domain '{domain}'. Available models: {sorted(model_files.keys())}")

    filepath = os.path.join(_get_artifacts_dir(), model_files[d])
    if not os.path.exists(filepath):
        raise RuntimeError(f"Model file not found for domain '{d}' at {filepath}")

    try:
        model = joblib.load(filepath)
        _MODELS_CACHE[d] = model
        logger.info(f"Loaded {d} model successfully from {filepath}")
        return model
    except Exception as e:
        raise RuntimeError(f"Failed to load {d} model from {filepath}: {e}") from e


get_model = load_model


def normalize_value(key: str, val: Any) -> Any:
    """Normalize and validate inputs against dataset codes. Raises ValueError on unknown values."""
    if key == "checking_account_status":
        s = str(val).lower().strip()
        upper = str(val).strip().upper()
        if upper in VALID_CHECKING_CODES:
            return upper
        # Check moderate/0-200 BEFORE >= 200 or < 0 so ">= 0 and < 200" maps to A12
        if any(tok in s for tok in ["0 and < 200", "0 <= ", "0-200", "< 200", "<200", "moderate", "avg", "average"]):
            return "A12"
        if any(tok in s for tok in [">= 200", ">=200", "> 200", "good", "high"]):
            return "A13"
        if any(tok in s for tok in ["< 0", "<0", "negative", "overdrawn", "poor", "bad", "low"]):
            return "A11"
        if s in ("none", "no account", "no checking", "no checking account"):
            return "A14"
        raise ValueError(
            f"Invalid checking_account_status '{val}'. Expected one of {sorted(VALID_CHECKING_CODES)} "
            f"or a recognized tier ('< 0', '>= 0 and < 200', '>= 200', 'none')."
        )

    if key == "credit_history":
        s = str(val).lower().strip()
        upper = str(val).strip().upper()
        if upper in VALID_HISTORY_CODES:
            return upper
        if s in ("clean", "excellent", "paid back", "no credits", "all paid"):
            return "A30"
        if s in ("good", "existing", "normal", "existing paid"):
            return "A32"
        if s in ("poor", "bad", "delay", "late"):
            return "A33"
        if s in ("critical", "default"):
            return "A34"
        raise ValueError(
            f"Invalid credit_history '{val}'. Expected one of {sorted(VALID_HISTORY_CODES)} "
            f"or ('clean', 'good', 'poor', 'critical')."
        )

    if key == "foreign_worker":
        if isinstance(val, bool):
            return "A201" if val else "A202"
        s = str(val).lower().strip()
        upper = str(val).strip().upper()
        if upper in VALID_FOREIGN_CODES:
            return upper
        if s in ("yes", "y", "true", "1", "foreign"):
            return "A201"
        if s in ("no", "n", "false", "0", "domestic"):
            return "A202"
        raise ValueError(f"Invalid foreign_worker '{val}'. Expected A201/A202 or yes/no.")

    if key == "autonomy_consent_flag":
        if isinstance(val, bool):
            return 1.0 if val else 0.0
        if isinstance(val, (int, float)) and val in (0, 1):
            return float(val)
        s = str(val).lower().strip()
        if s in ("1", "true", "yes"):
            return 1.0
        if s in ("0", "false", "no"):
            return 0.0
        raise ValueError(f"Invalid autonomy_consent_flag '{val}'. Expected 0/1 or true/false.")

    if key == "demographic_group":
        upper = str(val).strip().upper()
        if upper in ("A", "B", "C"):
            return upper
        raise ValueError(f"Invalid demographic_group '{val}'. Expected A, B, or C.")

    return val


def impute_features(domain: str, raw_input: Dict[str, Any]) -> Dict[str, Any]:
    """
    Merge validated user input with domain defaults and alias mappings.
    Includes both model features and protected audit fields in the returned dict;
    callers pass only domain model columns into predict_proba.
    """
    d = domain.lower().strip()
    clean_input = {k: v for k, v in raw_input.items() if not k.startswith("_")}

    if d == "finance":
        base = {**FINANCE_MODEL_DEFAULTS, **FINANCE_AUDIT_DEFAULTS}
        numeric_keys = {k for k, v in base.items() if isinstance(v, (int, float))}
        aliases = FINANCE_ALIASES
    elif d == "healthcare":
        base = {**HEALTHCARE_MODEL_DEFAULTS, **HEALTHCARE_AUDIT_DEFAULTS}
        numeric_keys = {k for k, v in base.items() if isinstance(v, (int, float))}
        aliases = HEALTHCARE_ALIASES
    elif d == "industrial":
        base = dict(INDUSTRIAL_MODEL_DEFAULTS)
        numeric_keys = {k for k, v in base.items() if isinstance(v, (int, float))}
        aliases = INDUSTRIAL_ALIASES
    else:
        raise ValueError(f"Unsupported domain '{domain}'")

    for k, v in clean_input.items():
        target_k = aliases.get(k.lower(), k)
        if target_k in base:
            val = normalize_value(target_k, v)
            if target_k in numeric_keys:
                try:
                    num_val = float(val)
                except (ValueError, TypeError) as exc:
                    raise ValueError(f"Field '{target_k}' must be numeric, got '{v}'") from exc
                if not math.isfinite(num_val):
                    raise ValueError(f"Field '{target_k}' must be finite, got '{v}'")
                if target_k in ("age_years", "patient_age", "duration_months", "credit_amount") and num_val < 0:
                    raise ValueError(f"Field '{target_k}' cannot be negative, got '{v}'")
                val = num_val
            base[target_k] = val
        elif target_k != "description":
            base[target_k] = v

    return base


def _model_columns_for_domain(domain: str) -> List[str]:
    if domain == "finance":
        return list(FINANCE_MODEL_DEFAULTS.keys())
    if domain == "healthcare":
        return list(HEALTHCARE_MODEL_DEFAULTS.keys())
    if domain == "industrial":
        return list(INDUSTRIAL_MODEL_DEFAULTS.keys())
    raise ValueError(f"No feature schema defined for domain '{domain}'")


def predict_probability(domain: str, input_data: Dict[str, Any]) -> Tuple[float, int, Dict[str, Any]]:
    """
    Predict probability of the SAFE/FAVORABLE outcome using real ML models.
    - finance: positive class is 1 (good credit) -> probs[1]
    - healthcare: target_diagnosis == 1 is high risk -> safe prob is probs[0]
    - industrial: machine_failure == 1 is failure -> safe prob is probs[0]
    Returns: (safe_probability, binary_pred, imputed_features)
    """
    d = domain.lower().strip()
    imputed = impute_features(d, input_data)
    model = load_model(d)
    cols = _model_columns_for_domain(d)

    row = {c: imputed.get(c) for c in cols}
    df = pd.DataFrame([row])
    probs = model.predict_proba(df)[0]

    if d == "finance":
        safe_prob = float(probs[1])
    elif d in ("healthcare", "industrial"):
        # Class 0 is safe/low-risk; class 1 is high-risk/failure
        safe_prob = float(probs[0])
    else:
        raise ValueError(f"Unsupported domain '{domain}'")

    pred = int(safe_prob >= 0.5)
    return safe_prob, pred, imputed


def _logistic_coefficient_attributions(
    model: Any,
    cols: List[str],
    defaults: Dict[str, Any],
    imputed: Dict[str, Any],
    labels: Dict[str, str],
) -> List[Dict[str, Any]]:
    """Compute exact log-odds contributions w_j * (x_j - baseline_j) grouped by original feature."""
    prep = model.named_steps["prep"]
    clf = model.named_steps["clf"]
    coef = clf.coef_[0]

    df_actual = pd.DataFrame([{c: imputed.get(c) for c in cols}])
    df_base = pd.DataFrame([{c: defaults.get(c) for c in cols}])
    x_enc = prep.transform(df_actual)[0]
    b_enc = prep.transform(df_base)[0]
    raw_contrib = coef * (x_enc - b_enc)

    # Map each encoded column back to its source feature name
    feature_names_out = list(prep.get_feature_names_out())
    grouped_deltas: Dict[str, float] = {c: 0.0 for c in cols}
    for enc_name, val in zip(feature_names_out, raw_contrib):
        # Names look like 'num__credit_amount' or 'cat__checking_account_status_A14'
        stripped = enc_name.split("__", 1)[-1]
        matched = next((c for c in sorted(cols, key=len, reverse=True) if stripped == c or stripped.startswith(c + "_")), None)
        if matched:
            grouped_deltas[matched] += float(val)

    attributions: List[Dict[str, Any]] = []
    for feature_name, friendly_label in labels.items():
        if feature_name not in grouped_deltas:
            continue
        delta_log_odds = grouped_deltas[feature_name]
        actual_val = imputed.get(feature_name)

        if feature_name == "credit_amount":
            val_str = f"{actual_val:,.0f} DM" if isinstance(actual_val, (int, float)) else str(actual_val)
        elif feature_name == "duration_months":
            val_str = f"{actual_val:.0f} months" if isinstance(actual_val, (int, float)) else str(actual_val)
        else:
            val_str = str(actual_val)

        direction = "favorable log-odds contribution" if delta_log_odds >= 0 else "risk log-odds contribution"
        sign = "+" if delta_log_odds >= 0 else ""
        desc = f"{friendly_label} is {val_str} ({sign}{delta_log_odds:.3f} log-odds, {direction})"

        attributions.append({
            "feature": feature_name,
            "label": friendly_label,
            "value": val_str,
            "raw_value": actual_val,
            "delta": round(delta_log_odds, 4),
            "impact_pct": round(delta_log_odds * 100.0, 2),
            "unit": "log_odds",
            "description": desc,
        })

    attributions.sort(key=lambda x: abs(x["delta"]), reverse=True)
    return attributions


def compute_feature_attributions(domain: str, input_data: Dict[str, Any]) -> List[Dict[str, Any]]:
    """
    Compute directional feature attributions:
    - LogisticRegression (finance): exact linear coefficient contributions in log-odds space.
    - Tree models (healthcare, industrial): single-feature safe-probability deltas against defaults.
    """
    d = domain.lower().strip()
    imputed = impute_features(d, input_data)
    model = load_model(d)

    if d == "finance":
        labels = {
            "checking_account_status": "Checking Account Status",
            "credit_amount": "Credit Loan Amount",
            "duration_months": "Loan Duration",
            "credit_history": "Credit History Rating",
            "savings_account": "Savings Account Tier",
            "employment_since": "Employment Length",
            "housing": "Housing Status",
            "installment_rate": "Installment Rate",
        }
        if hasattr(model, "named_steps") and hasattr(model.named_steps.get("clf"), "coef_"):
            return _logistic_coefficient_attributions(
                model, _model_columns_for_domain(d), FINANCE_MODEL_DEFAULTS, imputed, labels
            )
        defaults = FINANCE_MODEL_DEFAULTS
    elif d == "healthcare":
        defaults = HEALTHCARE_MODEL_DEFAULTS
        labels = {
            "patient_age": "Patient Age",
            "symptom_severity": "Symptom Severity Index",
            "historical_risk": "Historical Risk Score",
            "autonomy_consent_flag": "Autonomy Consent Verification",
        }
    elif d == "industrial":
        defaults = INDUSTRIAL_MODEL_DEFAULTS
        labels = {
            "sensor_temp": "Sensor Operating Temperature",
            "vibration_freq": "Vibration Frequency",
            "pressure_psi": "Chamber Pressure (PSI)",
        }
    else:
        raise ValueError(f"Unsupported domain '{domain}'")

    attributions: List[Dict[str, Any]] = []
    baseline_prob, _, _ = predict_probability(d, defaults)

    for feature_name, friendly_label in labels.items():
        actual_val = imputed.get(feature_name)
        perturbed = dict(defaults)
        perturbed[feature_name] = actual_val
        p_perturbed, _, _ = predict_probability(d, perturbed)
        delta = p_perturbed - baseline_prob
        impact_pct = round(delta * 100.0, 2)
        direction = "favorable safe-score delta" if impact_pct >= 0 else "risk delta"
        sign = "+" if impact_pct >= 0 else ""

        if feature_name == "patient_age":
            val_str = f"{actual_val:.0f} years" if isinstance(actual_val, (int, float)) else str(actual_val)
        elif feature_name == "sensor_temp":
            val_str = f"{actual_val:.1f} C" if isinstance(actual_val, (int, float)) else str(actual_val)
        else:
            val_str = str(actual_val)

        attributions.append({
            "feature": feature_name,
            "label": friendly_label,
            "value": val_str,
            "raw_value": actual_val,
            "delta": round(delta, 4),
            "impact_pct": impact_pct,
            "unit": "probability",
            "description": f"{friendly_label} is {val_str} ({sign}{impact_pct}% {direction})",
        })

    attributions.sort(key=lambda x: abs(x["delta"]), reverse=True)
    return attributions
