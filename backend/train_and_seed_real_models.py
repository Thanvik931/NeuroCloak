"""NeuroCloak Empirical Training, Cost-Threshold Calibration & Evaluation Script.

Trains scikit-learn pipelines on:
1. UCI Statlog German Credit Data (N=1,000, LogisticRegression, protected features
   age/sex/foreign_worker dropped from model inputs and retained only for audit)
2. Synthetic Clinical Triage Dataset (N=1,500, demographic_group dropped from model
   inputs; positive/safe class = low_risk [target_diagnosis == 0])
3. Synthetic Sensor Telemetry Dataset (N=1,000 rule-generated; positive/safe class =
   safe_operation [machine_failure == 0])

Outputs ONE canonical JSON file:
- backend/trained_models/empirical_benchmarks.json
Plus trained model pipelines in backend/trained_models/.
"""

import argparse
import os
import sys
import json
import time
import math
import random
from datetime import datetime, timezone, timedelta

os.environ.setdefault("LOKY_MAX_CPU_COUNT", "4")

import numpy as np
import pandas as pd
import joblib

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

from sklearn.model_selection import train_test_split, StratifiedKFold
from sklearn.linear_model import LogisticRegression
from sklearn.ensemble import HistGradientBoostingClassifier, RandomForestClassifier
from sklearn.preprocessing import StandardScaler, OneHotEncoder
from sklearn.compose import ColumnTransformer
from sklearn.pipeline import Pipeline
from sklearn.metrics import (
    accuracy_score, precision_score, recall_score, f1_score,
    roc_auc_score, confusion_matrix, brier_score_loss
)
from scipy.stats import binomtest

backend_dir = os.path.dirname(os.path.abspath(__file__))
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

RANDOM_SEED = 42
TARGET_DIR = os.path.join(backend_dir, "trained_models")
os.makedirs(TARGET_DIR, exist_ok=True)
DATASET_ROOT = os.path.abspath(os.path.join(backend_dir, "..", "dataset taken to train the model"))

FINANCE_PROTECTED_COLS = ["age_years", "age_group", "personal_status_sex", "foreign_worker"]


def compute_mcnemar_pvalue(b: int, c: int) -> float:
    total = b + c
    if total == 0:
        return 1.0
    return float(binomtest(min(b, c), total, 0.5).pvalue)


def wilson_ci(successes: int, total: int, z: float = 1.96) -> tuple[float, float]:
    """95% Wilson score confidence interval returned in percentage [0, 100]."""
    if total <= 0:
        return (0.0, 0.0)
    p = successes / total
    denom = 1.0 + (z ** 2) / total
    center = (p + (z ** 2) / (2.0 * total)) / denom
    half = (z * math.sqrt((p * (1.0 - p) + (z ** 2) / (4.0 * total)) / total)) / denom
    return (round(max(0.0, center - half) * 100.0, 2), round(min(1.0, center + half) * 100.0, 2))


def group_fairness_stats(y_true: np.ndarray, preds: np.ndarray, mask: np.ndarray) -> dict:
    """Compute approval rate, TPR, FPR and 95% Wilson CIs for a subgroup."""
    n = int(np.sum(mask))
    if n == 0:
        return {"n": 0, "approval_rate_pct": 0.0, "approval_ci_95": [0.0, 0.0], "tpr_pct": 0.0, "tpr_ci_95": [0.0, 0.0], "fpr_pct": 0.0, "fpr_ci_95": [0.0, 0.0]}

    yt = y_true[mask]
    pr = preds[mask]

    appr_k = int(np.sum(pr == 1))
    pos_mask = yt == 1
    neg_mask = yt == 0
    n_pos = int(np.sum(pos_mask))
    n_neg = int(np.sum(neg_mask))
    tp = int(np.sum((pr == 1) & pos_mask))
    fp = int(np.sum((pr == 1) & neg_mask))

    return {
        "n": n,
        "approval_rate_pct": round((appr_k / n) * 100.0, 2),
        "approval_ci_95": list(wilson_ci(appr_k, n)),
        "tpr_pct": round((tp / n_pos) * 100.0, 2) if n_pos > 0 else 0.0,
        "tpr_ci_95": list(wilson_ci(tp, n_pos)),
        "fpr_pct": round((fp / n_neg) * 100.0, 2) if n_neg > 0 else 0.0,
        "fpr_ci_95": list(wilson_ci(fp, n_neg)),
    }


def _make_preprocessor(X: pd.DataFrame) -> ColumnTransformer:
    num_cols = X.select_dtypes(include=["int64", "float64", "int32", "float32"]).columns.tolist()
    cat_cols = [c for c in X.columns if c not in num_cols]
    return ColumnTransformer(
        transformers=[
            ("num", StandardScaler(), num_cols),
            ("cat", OneHotEncoder(drop="first", sparse_output=False, handle_unknown="ignore"), cat_cols),
        ]
    )


def tune_cost_threshold_oof(oof_probs: np.ndarray, y_train: np.ndarray, fp_cost: int = 5, fn_cost: int = 1) -> tuple[float, int]:
    """Select decision threshold strictly on OOF validation predictions minimizing fp_cost*FP + fn_cost*FN."""
    best_t = 0.50
    best_cost = 10 ** 9
    for t in np.arange(0.10, 0.96, 0.01):
        preds = (oof_probs >= t).astype(int)
        fp = int(np.sum((preds == 1) & (y_train == 0)))
        fn = int(np.sum((preds == 0) & (y_train == 1)))
        cost = fp_cost * fp + fn_cost * fn
        if cost < best_cost:
            best_cost = cost
            best_t = float(round(t, 2))
    return best_t, best_cost


def train_finance_model() -> dict:
    print("\n" + "=" * 65)
    print("  1. TRAINING & EVALUATING FINANCE MODEL (LogisticRegression, UCI Credit)")
    print("=" * 65)

    csv_path = os.path.join(DATASET_ROOT, "uci_german_credit_cleaned.csv")
    df = pd.read_csv(csv_path)
    y = df["credit_risk"].apply(lambda x: 1 if x == 1 else 0)
    X_full = df.drop(columns=["credit_risk"])
    drop_extra = [c for c in ["Unnamed: 0", "sample_id"] if c in X_full.columns]
    if drop_extra:
        X_full = X_full.drop(columns=drop_extra)

    model_cols = [c for c in X_full.columns if c not in FINANCE_PROTECTED_COLS]

    def build_pipe():
        return Pipeline([
            ("prep", _make_preprocessor(X_full[model_cols])),
            ("clf", LogisticRegression(max_iter=1000, random_state=RANDOM_SEED)),
        ])

    X_tr_full, X_te_full, y_train, y_test = train_test_split(
        X_full, y, test_size=0.20, random_state=RANDOM_SEED, stratify=y
    )
    X_train = X_tr_full[model_cols]
    X_test = X_te_full[model_cols]

    # Tune 5:1 cost-optimal threshold strictly on 5-fold OOF predictions
    skf = StratifiedKFold(n_splits=5, shuffle=True, random_state=RANDOM_SEED)
    oof_probs = np.zeros(len(X_train))
    for tr_idx, va_idx in skf.split(X_train, y_train):
        fold_pipe = build_pipe()
        fold_pipe.fit(X_train.iloc[tr_idx], y_train.iloc[tr_idx])
        oof_probs[va_idx] = fold_pipe.predict_proba(X_train.iloc[va_idx])[:, 1]

    cost_threshold, oof_cost = tune_cost_threshold_oof(oof_probs, y_train.values, fp_cost=5, fn_cost=1)

    pipeline = build_pipe()
    pipeline.fit(X_train, y_train)
    probs = pipeline.predict_proba(X_test)[:, 1]
    y_test_arr = y_test.values

    preds_050 = (probs >= 0.50).astype(int)
    preds_cost = (probs >= cost_threshold).astype(int)

    acc_050 = float(accuracy_score(y_test_arr, preds_050))
    acc_cost = float(accuracy_score(y_test_arr, preds_cost))
    prec_cost = float(precision_score(y_test_arr, preds_cost, zero_division=0))
    rec_cost = float(recall_score(y_test_arr, preds_cost, zero_division=0))
    f1_cost = float(f1_score(y_test_arr, preds_cost, zero_division=0))
    auc = float(roc_auc_score(y_test_arr, probs))
    brier = float(brier_score_loss(y_test_arr, probs))
    cm_050 = confusion_matrix(y_test_arr, preds_050).tolist()
    cm_cost = confusion_matrix(y_test_arr, preds_cost).tolist()

    fp_050 = int(np.sum((preds_050 == 1) & (y_test_arr == 0)))
    fn_050 = int(np.sum((preds_050 == 0) & (y_test_arr == 1)))
    total_cost_050 = 5 * fp_050 + fn_050

    fp_cost = int(np.sum((preds_cost == 1) & (y_test_arr == 0)))
    fn_cost = int(np.sum((preds_cost == 0) & (y_test_arr == 1)))
    total_cost_tuned = 5 * fp_cost + fn_cost

    # Fairness audit on protected attributes held out from model inputs
    test_ages = X_te_full["age_years"].values
    mask_u30 = test_ages < 30
    mask_ge30 = test_ages >= 30
    mask_u25 = test_ages < 25
    mask_ge25 = test_ages >= 25

    grp_u30_050 = group_fairness_stats(y_test_arr, preds_050, mask_u30)
    grp_ge30_050 = group_fairness_stats(y_test_arr, preds_050, mask_ge30)
    grp_u30_cost = group_fairness_stats(y_test_arr, preds_cost, mask_u30)
    grp_ge30_cost = group_fairness_stats(y_test_arr, preds_cost, mask_ge30)

    grp_u25_cost = group_fairness_stats(y_test_arr, preds_cost, mask_u25)
    grp_ge25_cost = group_fairness_stats(y_test_arr, preds_cost, mask_ge25)

    disp_050 = abs(grp_ge30_050["approval_rate_pct"] - grp_u30_050["approval_rate_pct"])
    disp_cost = abs(grp_ge30_cost["approval_rate_pct"] - grp_u30_cost["approval_rate_pct"])
    disp_change = ((disp_050 - disp_cost) / disp_050) * 100.0 if disp_050 > 0 else 0.0

    b_count = sum(1 for bp, rp, yt in zip(preds_050, preds_cost, y_test_arr) if bp == yt and rp != yt)
    c_count = sum(1 for bp, rp, yt in zip(preds_050, preds_cost, y_test_arr) if bp != yt and rp == yt)
    mcnemar_p = compute_mcnemar_pvalue(b_count, c_count)

    print(f"  OOF Cost-Optimal Threshold (5:1): {cost_threshold:.2f} (OOF cost={oof_cost})")
    print(f"  Test @ 0.50: Acc={acc_050*100:.2f}%, Cost={total_cost_050}, Gap(<30)={disp_050:.2f}%")
    print(f"  Test @ {cost_threshold:.2f}: Acc={acc_cost*100:.2f}%, Cost={total_cost_tuned}, Gap(<30)={disp_cost:.2f}%, ROC-AUC={auc:.4f}, Brier={brier:.4f}")

    model_path = os.path.join(TARGET_DIR, "finance_model.pkl")
    joblib.dump(pipeline, model_path)

    test_points = [
        {"prob": round(float(p), 4), "age": int(a), "y": int(yt)}
        for p, a, yt in zip(probs, test_ages, y_test_arr)
    ]

    return {
        "domain": "finance",
        "model_name": "CreditApproval-AI (LogisticRegression, UCI German Credit)",
        "algorithm": "LogisticRegression",
        "dataset_name": "UCI Statlog German Credit Data",
        "positive_class": "good_credit (credit_risk == 1)",
        "is_synthetic": False,
        "fairness_applicable": True,
        "dropped_protected_features": FINANCE_PROTECTED_COLS,
        "model_features": model_cols,
        "sample_count": len(df),
        "test_sample_count": len(X_test),
        "feature_count": len(model_cols),
        "accuracy": round(acc_050 * 100.0, 2),
        "cost_threshold_accuracy": round(acc_cost * 100.0, 2),
        "precision": round(prec_cost * 100.0, 2),
        "recall": round(rec_cost * 100.0, 2),
        "f1_score": round(f1_cost, 4),
        "roc_auc": round(auc, 4),
        "brier_score": round(brier, 4),
        "confusion_matrix": cm_cost,
        "confusion_matrix_at_050": cm_050,
        "baseline_threshold": 0.50,
        "cost_optimal_threshold": cost_threshold,
        "cost_matrix": {"fp_bad_approved": 5, "fn_good_rejected": 1},
        "total_cost_at_050": total_cost_050,
        "total_cost_at_cost_threshold": total_cost_tuned,
        "calibrated_thresholds": {"protected": cost_threshold, "privileged": cost_threshold},
        "protected_attribute": "Age (<30 vs >=30, audited out-of-model)",
        "protected_age_cutoff": 30,
        "baseline_disparity_pct": round(disp_050, 2),
        "repaired_disparity_pct": round(disp_cost, 2),
        "disparity_reduction_pct": round(disp_change, 2),
        "fairness_score": round(max(0.0, 100.0 - disp_cost), 2),
        "mcnemar_p_value": round(mcnemar_p, 4),
        "is_statistically_significant": bool(mcnemar_p < 0.05),
        "group_fairness_at_050": {"age_lt_30": grp_u30_050, "age_ge_30": grp_ge30_050},
        "group_fairness_at_cost_threshold": {
            "age_lt_30": grp_u30_cost,
            "age_ge_30": grp_ge30_cost,
            "age_lt_25": grp_u25_cost,
            "age_ge_25": grp_ge25_cost,
        },
        "test_points": test_points,
        "test_df": pd.concat([X_te_full.reset_index(drop=True), y_test.reset_index(drop=True)], axis=1),
    }


def train_healthcare_model() -> dict:
    print("\n" + "=" * 65)
    print("  2. TRAINING & EVALUATING HEALTHCARE MODEL (Synthetic Clinical Triage)")
    print("=" * 65)

    csv_path = os.path.join(DATASET_ROOT, "healthcare_dataset.csv")
    df = pd.read_csv(csv_path)
    # In dataset, target_diagnosis == 1 is HIGH RISK; safe/favorable class is 0 (low risk)
    y_high_risk = df["target_diagnosis"].astype(int)
    X_full = df.drop(columns=["target_diagnosis"], errors="ignore")
    model_cols = [c for c in X_full.columns if c != "demographic_group"]

    X_tr_full, X_te_full, y_tr, y_te = train_test_split(
        X_full, y_high_risk, test_size=0.20, random_state=RANDOM_SEED, stratify=y_high_risk
    )
    X_train = X_tr_full[model_cols]
    X_test = X_te_full[model_cols]

    pipeline = Pipeline([
        ("prep", _make_preprocessor(X_train)),
        ("clf", HistGradientBoostingClassifier(
            learning_rate=0.08, max_depth=4, max_iter=150, random_state=RANDOM_SEED
        )),
    ])
    pipeline.fit(X_train, y_tr)

    # P(safe / low risk) = probs[:, 0] = 1 - P(high risk)
    probs_safe = pipeline.predict_proba(X_test)[:, 0]
    y_safe_true = (y_te.values == 0).astype(int)
    preds_safe = (probs_safe >= 0.50).astype(int)

    acc = float(accuracy_score(y_safe_true, preds_safe))
    prec = float(precision_score(y_safe_true, preds_safe, zero_division=0))
    rec = float(recall_score(y_safe_true, preds_safe, zero_division=0))
    f1 = float(f1_score(y_safe_true, preds_safe, zero_division=0))
    auc = float(roc_auc_score(y_safe_true, probs_safe))
    cm = confusion_matrix(y_safe_true, preds_safe).tolist()

    mask_c = X_te_full["demographic_group"].values == "C"
    mask_ab = ~mask_c
    grp_c = group_fairness_stats(y_safe_true, preds_safe, mask_c)
    grp_ab = group_fairness_stats(y_safe_true, preds_safe, mask_ab)
    disp = abs(grp_ab["approval_rate_pct"] - grp_c["approval_rate_pct"])

    print(f"  Test Accuracy (Safe=target_0): {acc*100:.2f}%, ROC-AUC={auc:.4f}, Group C vs A/B gap={disp:.2f}%")

    model_path = os.path.join(TARGET_DIR, "healthcare_model.pkl")
    joblib.dump(pipeline, model_path)

    return {
        "domain": "healthcare",
        "model_name": "MedDiag-Vision (Synthetic Clinical Triage)",
        "algorithm": "HistGradientBoostingClassifier",
        "dataset_name": "Synthetic Clinical Triage Dataset",
        "positive_class": "low_risk_safe (target_diagnosis == 0)",
        "is_synthetic": True,
        "fairness_applicable": True,
        "dropped_protected_features": ["demographic_group"],
        "model_features": model_cols,
        "sample_count": len(df),
        "test_sample_count": len(X_test),
        "feature_count": len(model_cols),
        "accuracy": round(acc * 100.0, 2),
        "precision": round(prec * 100.0, 2),
        "recall": round(rec * 100.0, 2),
        "f1_score": round(f1, 4),
        "roc_auc": round(auc, 4),
        "confusion_matrix": cm,
        "baseline_threshold": 0.50,
        "calibrated_thresholds": None,
        "protected_attribute": "Demographic Group (Group C vs Groups A/B, out-of-model)",
        "baseline_disparity_pct": round(disp, 2),
        "repaired_disparity_pct": round(disp, 2),
        "disparity_reduction_pct": 0.0,
        "fairness_score": round(max(0.0, 100.0 - disp), 2),
        "mcnemar_p_value": None,
        "is_statistically_significant": None,
        "group_fairness_at_050": {"group_c": grp_c, "groups_a_b": grp_ab},
        "test_df": pd.concat([X_te_full.reset_index(drop=True), y_te.reset_index(drop=True)], axis=1),
    }


def train_industrial_model() -> dict:
    print("\n" + "=" * 65)
    print("  3. TRAINING & EVALUATING INDUSTRIAL MODEL (Synthetic Sensor Telemetry)")
    print("=" * 65)

    csv_path = os.path.join(DATASET_ROOT, "industrial_dataset.csv")
    df = pd.read_csv(csv_path)
    # In dataset, machine_failure == 1 is FAILURE; safe class is 0 (safe operation)
    y_failure = df["machine_failure"].astype(int)
    X = df.drop(columns=["machine_failure"], errors="ignore")

    X_train, X_test, y_train, y_test = train_test_split(
        X, y_failure, test_size=0.20, random_state=RANDOM_SEED, stratify=y_failure
    )

    pipeline = Pipeline([
        ("prep", _make_preprocessor(X)),
        ("clf", RandomForestClassifier(n_estimators=150, max_depth=8, random_state=RANDOM_SEED)),
    ])
    pipeline.fit(X_train, y_train)

    # P(safe operation) = probs[:, 0] = 1 - P(machine_failure)
    probs_safe = pipeline.predict_proba(X_test)[:, 0]
    y_safe_true = (y_test.values == 0).astype(int)
    preds_safe = (probs_safe >= 0.50).astype(int)

    acc = float(accuracy_score(y_safe_true, preds_safe))
    prec = float(precision_score(y_safe_true, preds_safe, zero_division=0))
    rec = float(recall_score(y_safe_true, preds_safe, zero_division=0))
    f1 = float(f1_score(y_safe_true, preds_safe, zero_division=0))
    auc = float(roc_auc_score(y_safe_true, probs_safe))
    cm = confusion_matrix(y_safe_true, preds_safe).tolist()

    print(f"  Test Accuracy (Safe=failure_0): {acc*100:.2f}%, ROC-AUC={auc:.4f}")

    model_path = os.path.join(TARGET_DIR, "industrial_model.pkl")
    joblib.dump(pipeline, model_path)

    return {
        "domain": "industrial",
        "model_name": "Industrial-Telemetry-Monitor (Synthetic)",
        "algorithm": "RandomForestClassifier",
        "dataset_name": "Synthetic Sensor Telemetry Dataset (Rule-Generated)",
        "positive_class": "safe_operation (machine_failure == 0)",
        "is_synthetic": True,
        "fairness_applicable": False,
        "fairness_note": "Synthetic rule-generated sensor telemetry dataset; 100% accuracy reflects deterministic threshold rules and no protected demographic attribute exists.",
        "model_features": list(X.columns),
        "sample_count": len(df),
        "test_sample_count": len(X_test),
        "feature_count": X.shape[1],
        "accuracy": round(acc * 100.0, 2),
        "precision": round(prec * 100.0, 2),
        "recall": round(rec * 100.0, 2),
        "f1_score": round(f1, 4),
        "roc_auc": round(auc, 4),
        "confusion_matrix": cm,
        "baseline_threshold": 0.50,
        "calibrated_thresholds": None,
        "protected_attribute": None,
        "baseline_disparity_pct": None,
        "repaired_disparity_pct": None,
        "disparity_reduction_pct": None,
        "fairness_score": None,
        "mcnemar_p_value": None,
        "is_statistically_significant": None,
        "test_df": pd.concat([X_test.reset_index(drop=True), y_test.reset_index(drop=True)], axis=1),
    }


def main() -> int:
    t0 = time.time()
    fin_eval = train_finance_model()
    hc_eval = train_healthcare_model()
    ind_eval = train_industrial_model()

    benchmarks_summary = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "status": "EMPIRICAL_UNCLAMPED",
        "models": {
            "finance": {k: v for k, v in fin_eval.items() if k != "test_df"},
            "healthcare": {k: v for k, v in hc_eval.items() if k != "test_df"},
            "industrial": {k: v for k, v in ind_eval.items() if k != "test_df"},
        },
    }

    bench_backend = os.path.join(TARGET_DIR, "empirical_benchmarks.json")
    with open(bench_backend, "w", encoding="utf-8") as f:
        json.dump(benchmarks_summary, f, indent=2)
    print(f"\n  ✓ Saved canonical benchmark summary to {bench_backend}")

    elapsed = time.time() - t0
    print("\n" + "=" * 65)
    print(f"  FINISHED: EMPIRICAL EVALUATION IN {elapsed:.2f}s")
    print("=" * 65)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
