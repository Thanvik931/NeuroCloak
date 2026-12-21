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


def test_industrial_cdt_verdict_direction():
    """Healthy industrial telemetry must be APPROVED and failing telemetry must be BLOCKED."""
    healthy = cdt_simulate("sys-ind", "industrial", {"sensor_temp": 80, "vibration_freq": 55, "pressure_psi": 110})
    failing = cdt_simulate("sys-ind", "industrial", {"sensor_temp": 125, "vibration_freq": 85, "pressure_psi": 170})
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


def test_cdt_uses_cost_optimal_finance_threshold():
    """CDT simulator applies the empirical 5:1 cost-optimal finance threshold from benchmarks."""
    benchmarks = load_empirical_benchmarks()
    fin_meta = benchmarks["models"]["finance"]
    expected_cost_thresh = fin_meta["cost_optimal_threshold"]

    res = cdt_simulate("test-sys-01", "finance", {
        "age": 27,
        "credit_amount": 3500,
        "duration_months": 18,
    })
    assert res["appliedThreshold"] == pytest.approx(expected_cost_thresh, abs=1e-4)
    assert all(f["biasType"] != "distributional_shift" for f in res["biasFlags"])
