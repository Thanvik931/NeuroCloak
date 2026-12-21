"""Tests for Real ML Engine inference, class direction, input validation, and attributions."""

import pytest
from services import real_ml_engine as real_ml
from services.cdt_simulator import cdt_simulate, load_empirical_benchmarks


def test_real_models_loaded():
    """All domain ML models must load cleanly with scikit-learn 1.8.0."""
    for d in ("finance", "healthcare", "industrial"):
        pipeline = real_ml.get_model(d)
        assert pipeline is not None
        assert hasattr(pipeline, "predict_proba")


def test_unsupported_domain_fails_loudly():
    """Requesting an unmodeled domain must raise ValueError instead of silent 0.75 fallback."""
    with pytest.raises(ValueError):
        real_ml.predict_probability("unknown_domain", {"x": 1})


def test_good_case_beats_bad_case_in_every_domain():
    """A clearly good case must receive a higher safe/approval probability than a clearly bad one in every domain."""
    # Finance
    fin_good, _, _ = real_ml.predict_probability("finance", {
        "checking_account_status": ">= 200",
        "history": "clean",
        "credit_amount": 1000,
        "duration_months": 6,
    })
    fin_bad, _, _ = real_ml.predict_probability("finance", {
        "checking_account_status": "< 0",
        "history": "poor",
        "credit_amount": 15000,
        "duration_months": 48,
    })
    assert fin_good > fin_bad

    # Healthcare (must work WITHOUT demographic_group; class 1 = high risk -> safe = 1 - P(high risk))
    hc_good, _, _ = real_ml.predict_probability("healthcare", {
        "patient_age": 25,
        "symptom_severity": 1,
        "historical_risk": 0.10,
        "autonomy_consent_flag": 1,
    })
    hc_bad, _, _ = real_ml.predict_probability("healthcare", {
        "patient_age": 80,
        "symptom_severity": 9,
        "historical_risk": 0.90,
        "autonomy_consent_flag": 1,
    })
    assert hc_good > 0.5
    assert hc_bad < 0.5
    assert hc_good > hc_bad

    # Industrial (class 1 = failure -> safe = 1 - P(failure))
    ind_good, _, _ = real_ml.predict_probability("industrial", {
        "sensor_temp": 80,
        "vibration_freq": 55,
        "pressure_psi": 110,
    })
    ind_bad, _, _ = real_ml.predict_probability("industrial", {
        "sensor_temp": 125,
        "vibration_freq": 85,
        "pressure_psi": 170,
    })
    assert ind_good > 0.5
    assert ind_bad < 0.5
    assert ind_good > ind_bad


def test_industrial_cdt_verdict_direction(flask_app):
    """Healthy industrial telemetry must be APPROVED and failing telemetry must be BLOCKED."""
    from lib.mongodb import get_db

    db = get_db()
    ind_sys = db["aisystems"].find_one({"domain": "industrial"})
    assert ind_sys is not None
    ind_id = str(ind_sys["_id"])

    healthy = cdt_simulate(ind_id, "industrial", {"sensor_temp": 80, "vibration_freq": 55, "pressure_psi": 110})
    failing = cdt_simulate(ind_id, "industrial", {"sensor_temp": 125, "vibration_freq": 85, "pressure_psi": 170})
    assert healthy["status"] == "APPROVED"
    assert failing["status"] == "BLOCKED"


def test_finance_drops_protected_attributes_from_model():
    """Changing only protected attributes (age, sex, foreign_worker) does not change finance model probability."""
    p_young, _, _ = real_ml.predict_probability("finance", {"age": 22, "credit_amount": 5000, "foreign_worker": "yes"})
    p_older, _, _ = real_ml.predict_probability("finance", {"age": 50, "credit_amount": 5000, "foreign_worker": "no"})
    assert p_young == pytest.approx(p_older, abs=1e-9)


def test_input_validation_and_mapping():
    """Unknown categorical values must raise ValueError; moderate checking and history aliases map correctly."""
    with pytest.raises(ValueError):
        real_ml.predict_probability("finance", {"checking": "banana"})

    with pytest.raises(ValueError):
        real_ml.predict_probability("finance", {"history": "unknown_history"})

    imp_mod = real_ml.impute_features("finance", {"checking": ">= 0 and < 200"})
    assert imp_mod["checking_account_status"] == "A12"

    p_clean, _, imp_clean = real_ml.predict_probability("finance", {"history": "clean"})
    p_poor, _, imp_poor = real_ml.predict_probability("finance", {"history": "poor"})
    assert imp_clean["credit_history"] == "A30"
    assert imp_poor["credit_history"] == "A33"
    assert p_clean != p_poor


def test_logistic_regression_coefficient_attributions():
    """Finance LogisticRegression attributions must report exact log-odds contributions."""
    attrs = real_ml.compute_feature_attributions("finance", {
        "checking": "< 0",
        "credit_amount": 12000,
        "duration_months": 48,
    })
    assert isinstance(attrs, list)
    assert len(attrs) > 0
    assert attrs[0]["unit"] == "log_odds"
    assert "delta" in attrs[0]


def test_cdt_uses_cost_optimal_finance_threshold(flask_app):
    """CDT simulator applies the empirical 5:1 cost-optimal finance threshold from benchmarks."""
    from lib.mongodb import get_db

    db = get_db()
    fin_sys = db["aisystems"].find_one({"domain": "finance"})
    assert fin_sys is not None
    fin_id = str(fin_sys["_id"])

    benchmarks = load_empirical_benchmarks()
    fin_meta = benchmarks["models"]["finance"]
    expected_cost_thresh = fin_meta["cost_optimal_threshold"]

    res = cdt_simulate(fin_id, "finance", {
        "age": 27,
        "credit_amount": 3500,
        "duration_months": 18,
    })
    assert res["appliedThreshold"] == pytest.approx(expected_cost_thresh, abs=1e-4)
    assert all(f["biasType"] != "distributional_shift" for f in res["biasFlags"])
    assert all(f["corrected"] is False for f in res["biasFlags"])


def test_cdt_fails_closed_when_no_active_rules(flask_app):
    """Simulation on a system with zero persisted governance rules must fail closed."""
    from bson import ObjectId

    res = cdt_simulate(str(ObjectId()), "finance", {
        "checking_account_status": ">= 200",
        "history": "clean",
        "credit_amount": 1000,
        "duration_months": 6,
    })
    assert res["status"] == "FLAGGED"
    assert res["governanceStatus"] == "NO_ACTIVE_GOVERNANCE_RULES"
    assert res["ethicsChecks"] == []
    assert res["ethicalComplianceRate"] == 0.0

    bad_id_res = cdt_simulate("not-an-objectid", "finance", {
        "checking_account_status": ">= 200",
        "history": "clean",
        "credit_amount": 1000,
        "duration_months": 6,
    })
    assert bad_id_res["status"] == "FLAGGED"
    assert bad_id_res["governanceStatus"] == "GOVERNANCE_RULE_LOOKUP_FAILED"


def test_cdt_unknown_rule_category_and_structured_condition(flask_app):
    """Unknown categories fail closed; structured condition predicates evaluate directly against input."""
    from datetime import datetime, timezone
    from lib.mongodb import get_db

    db = get_db()
    now = datetime.now(timezone.utc)
    sys_res = db["aisystems"].insert_one({
        "name": "Rule Evaluation Test System",
        "domain": "finance",
        "isActive": True,
        "createdAt": now,
        "updatedAt": now,
    })
    sys_oid = sys_res.inserted_id
    sys_id = str(sys_oid)

    db["governancerules"].insert_one({
        "aiSystemId": sys_oid,
        "name": "Loan Cap Check",
        "description": "Reject loans over 10000",
        "category": "legal",
        "severity": "HIGH",
        "isActive": True,
        "weight": 0.25,
        "condition": {"field": "credit_amount", "operator": "lte", "value": 10000},
        "createdAt": now,
        "updatedAt": now,
    })

    # Structured condition fails when credit_amount > 10000
    fail_res = cdt_simulate(sys_id, "finance", {"credit_amount": 15000, "duration_months": 12})
    assert fail_res["ethicsChecks"][0]["passed"] is False

    # Add unknown category rule -> fails closed even if previously approved
    mystery_res = db["governancerules"].insert_one({
        "aiSystemId": sys_oid,
        "name": "Mystery Category Rule",
        "description": "Should fail closed",
        "category": "unsupported_cat",
        "severity": "HIGH",
        "isActive": True,
        "weight": 0.25,
        "createdAt": now,
        "updatedAt": now,
    })
    unknown_res = cdt_simulate(sys_id, "finance", {"credit_amount": 1000, "duration_months": 6})
    mystery_check = next(c for c in unknown_res["ethicsChecks"] if c["ruleId"] == mystery_res.inserted_id)
    assert mystery_check["passed"] is False


def test_cdt_input_and_control_validation(flask_app):
    """CDT simulator rejects non-dict/empty inputs and out-of-range control parameters."""
    from lib.mongodb import get_db

    db = get_db()
    fin_id = str(db["aisystems"].find_one({"domain": "finance"})["_id"])

    with pytest.raises(ValueError):
        cdt_simulate(fin_id, "finance", {})
    with pytest.raises(ValueError):
        cdt_simulate(fin_id, "finance", ["invalid"])  # type: ignore[arg-type]
    with pytest.raises(ValueError):
        cdt_simulate(fin_id, "finance", {"credit_amount": 1000, "_threshold_calibration": 1.5})
    with pytest.raises(ValueError):
        cdt_simulate(fin_id, "finance", {"credit_amount": 1000, "_threshold_calibration": True})
    with pytest.raises(ValueError):
        cdt_simulate(fin_id, "finance", {"credit_amount": 1000, "_bias_injection_probability": -0.1})
