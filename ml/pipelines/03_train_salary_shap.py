"""
ML Pipeline 03: Market Value / Salary Prediction + Explainable AI (SHAP)
- Trains and compares 3 models on 5-fold CV + 80/20 holdout:
  1) Ridge Regression (Linear Baseline)
  2) Random Forest Regressor (Bagged Ensemble Baseline)
  3) LightGBM Regressor (Primary Model) + Quantile Regressors (p15 / p85)
- Attaches SHAP TreeExplainer for exact per-feature dollar attributions.
- Saves salary_model_bundle.joblib and salary_metrics.json to ml/artifacts/.
"""
from __future__ import annotations

import json
from pathlib import Path
import re
import time

import joblib
import lightgbm as lgb
import numpy as np
import pandas as pd
import shap
from sklearn.ensemble import RandomForestRegressor
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import KFold, train_test_split

TAXONOMY_PATH = Path("d:/Hackhathon/ml/data/taxonomy/tech_skills.json")
CORPUS_PATH = Path("d:/Hackhathon/ml/data/processed/jobs_corpus.parquet")
ARTIFACTS_DIR = Path("d:/Hackhathon/ml/artifacts")

SENIORITY_MAP = {
    "Junior": 0,
    "Mid": 1,
    "Senior": 2,
    "Staff/Principal": 3,
}


def infer_location_tier(location: str) -> int:
    loc = (location or "").lower()
    if any(k in loc for k in ("san francisco", "new york", "seattle", "boston", "bay area")):
        return 3  # Tier 1 US Tech Hub
    if any(k in loc for k in ("austin", "remote (us)", "united states", "usa", "chicago", "denver")):
        return 2  # US Standard / US Remote
    if any(k in loc for k in ("london", "toronto", "berlin", "uk", "canada", "germany", "europe")):
        return 1  # UK / EU / Canada
    return 0  # Global / Emerging Market Remote


def _safe_col(prefix: str, label: str) -> str:
    slug = re.sub(r"[^A-Za-z0-9]+", "_", label).strip("_")
    return f"{prefix}_{slug}"


def build_feature_matrix(
    df: pd.DataFrame,
    role_families: list[str],
    top_skills: list[str],
    advanced_skills: set[str],
) -> tuple[pd.DataFrame, dict[str, str]]:
    display_map: dict[str, str] = {
        "seniority_level": "Seniority Level",
        "location_tier": "Location Market Tier",
        "is_remote": "Remote Work Mode",
        "is_hybrid": "Hybrid Work Mode",
        "skill_count": "Total Verified Skills",
        "advanced_skill_count": "Advanced/Specialized Skills",
    }
    role_cols = [(fam, _safe_col("role", fam)) for fam in role_families]
    skill_cols = [(sk, _safe_col("skill", sk)) for sk in top_skills]
    for fam, col in role_cols:
        display_map[col] = f"Role: {fam}"
    for sk, col in skill_cols:
        display_map[col] = sk

    rows = []
    for _, r in df.iterrows():
        raw_skills = r["extracted_skills"]
        skills = set(raw_skills.tolist() if hasattr(raw_skills, "tolist") else (raw_skills or []))
        remote_raw = str(r.get("remote_type", "Remote")).lower()
        feat: dict[str, float] = {
            "seniority_level": float(SENIORITY_MAP.get(str(r.get("seniority", "Mid")), 1)),
            "location_tier": float(infer_location_tier(str(r.get("location", "Remote")))),
            "is_remote": 1.0 if "remote" in remote_raw else 0.0,
            "is_hybrid": 1.0 if "hybrid" in remote_raw else 0.0,
            "skill_count": float(len(skills)),
            "advanced_skill_count": float(len(skills & advanced_skills)),
        }
        rf = str(r.get("role_family", "Software Engineering"))
        for fam, col in role_cols:
            feat[col] = 1.0 if rf == fam else 0.0
        for sk, col in skill_cols:
            feat[col] = 1.0 if sk in skills else 0.0
        rows.append(feat)
    return pd.DataFrame(rows), display_map


def _eval_dollar_metrics(y_true_log: np.ndarray, y_pred_log: np.ndarray) -> dict[str, float]:
    y_true = np.expm1(y_true_log)
    y_pred = np.expm1(y_pred_log)
    mae = float(mean_absolute_error(y_true, y_pred))
    rmse = float(np.sqrt(mean_squared_error(y_true, y_pred)))
    r2 = float(r2_score(y_true, y_pred))
    mape = float(np.mean(np.abs((y_true - y_pred) / np.clip(y_true, 1.0, None))) * 100.0)
    return {
        "mae_usd": round(mae, 0),
        "rmse_usd": round(rmse, 0),
        "r2": round(r2, 4),
        "mape_pct": round(mape, 2),
    }


def main() -> None:
    t0 = time.perf_counter()
    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)

    tax = json.loads(TAXONOMY_PATH.read_text(encoding="utf-8"))
    advanced_skills = {
        s["canonical_name"]
        for s in tax["skills"]
        if s.get("tier") in ("Advanced", "Specialized")
    }

    df = pd.read_parquet(CORPUS_PATH)
    df = df[df["salary_mid"].notna() & (df["salary_mid"] >= 35000)].reset_index(drop=True)
    print(f"Training salary models on {len(df)} salary-tagged job postings...")

    role_families = sorted(df["role_family"].unique().tolist())
    skill_counts = pd.Series([s for sks in df["extracted_skills"] for s in sks]).value_counts()
    top_skills = skill_counts[skill_counts >= 20].head(90).index.tolist()

    X, display_map = build_feature_matrix(df, role_families, top_skills, advanced_skills)
    y_log = np.log1p(df["salary_mid"].astype(float).to_numpy())
    feature_names = list(X.columns)

    X_train, X_test, y_train, y_test = train_test_split(
        X, y_log, test_size=0.20, random_state=42
    )

    models = {
        "Ridge_Regression": Ridge(alpha=5.0),
        "Random_Forest": RandomForestRegressor(
            n_estimators=140, max_depth=16, min_samples_leaf=4, random_state=42, n_jobs=-1
        ),
        "LightGBM_Primary": lgb.LGBMRegressor(
            n_estimators=320,
            learning_rate=0.05,
            num_leaves=31,
            subsample=0.85,
            colsample_bytree=0.85,
            min_child_samples=15,
            random_state=42,
            verbose=-1,
        ),
    }

    comparison: dict[str, dict] = {}
    kf = KFold(n_splits=5, shuffle=True, random_state=42)

    for name, mdl in models.items():
        cv_r2s = []
        cv_maes = []
        for tr_idx, va_idx in kf.split(X_train):
            mdl_cv = mdl.__class__(**mdl.get_params())
            mdl_cv.fit(X_train.iloc[tr_idx], y_train[tr_idx])
            pred_va = mdl_cv.predict(X_train.iloc[va_idx])
            m = _eval_dollar_metrics(y_train[va_idx], pred_va)
            cv_r2s.append(m["r2"])
            cv_maes.append(m["mae_usd"])

        mdl.fit(X_train, y_train)
        pred_test = mdl.predict(X_test)
        holdout_m = _eval_dollar_metrics(y_test, pred_test)
        holdout_m["cv5_r2_mean"] = round(float(np.mean(cv_r2s)), 4)
        holdout_m["cv5_mae_usd_mean"] = round(float(np.mean(cv_maes)), 0)
        comparison[name] = holdout_m
        print(f"  {name:18s} -> Holdout R²={holdout_m['r2']:.4f}, MAE=${holdout_m['mae_usd']:,.0f}, MAPE={holdout_m['mape_pct']:.2f}%")

    # Refit primary LightGBM + Quantile Regressors (p15, p85) on full dataset for production inference
    primary_lgb = lgb.LGBMRegressor(
        n_estimators=320,
        learning_rate=0.05,
        num_leaves=31,
        subsample=0.85,
        colsample_bytree=0.85,
        min_child_samples=15,
        random_state=42,
        verbose=-1,
    )
    primary_lgb.fit(X, y_log)

    q15_lgb = lgb.LGBMRegressor(
        objective="quantile",
        alpha=0.15,
        n_estimators=220,
        learning_rate=0.05,
        num_leaves=23,
        random_state=42,
        verbose=-1,
    )
    q15_lgb.fit(X, y_log)

    q85_lgb = lgb.LGBMRegressor(
        objective="quantile",
        alpha=0.85,
        n_estimators=220,
        learning_rate=0.05,
        num_leaves=23,
        random_state=42,
        verbose=-1,
    )
    q85_lgb.fit(X, y_log)

    # SHAP TreeExplainer for global & per-profile dollar explanations
    print("Computing global SHAP feature attributions...")
    explainer = shap.TreeExplainer(primary_lgb)
    sample_X = X_test.iloc[:500]
    shap_vals = explainer.shap_values(sample_X)
    base_val_log = float(np.atleast_1d(explainer.expected_value)[0])
    base_salary_usd = float(np.expm1(base_val_log))

    # Convert mean |log-SHAP| into approximate mean dollar impact
    mean_abs_log = np.mean(np.abs(shap_vals), axis=0)
    mean_signed_log = np.mean(shap_vals, axis=0)
    global_importance = []
    for fname, abs_l, sgn_l in sorted(
        zip(feature_names, mean_abs_log, mean_signed_log), key=lambda x: -x[1]
    )[:25]:
        approx_usd = float(base_salary_usd * (np.expm1(abs_l)))
        global_importance.append(
            {
                "feature": display_map.get(fname, fname),
                "raw_feature": fname,
                "mean_abs_shap_usd": round(approx_usd, 0),
                "mean_log_shap": round(float(sgn_l), 5),
            }
        )

    bundle = {
        "primary_model": primary_lgb,
        "q15_model": q15_lgb,
        "q85_model": q85_lgb,
        "feature_names": feature_names,
        "feature_display_map": display_map,
        "role_families": role_families,
        "top_skills": top_skills,
        "advanced_skills": sorted(advanced_skills),
        "base_value_log": base_val_log,
        "base_salary_usd": round(base_salary_usd, 0),
    }
    joblib.dump(bundle, ARTIFACTS_DIR / "salary_model_bundle.joblib", compress=3)

    metrics_payload = {
        "training_rows": int(len(df)),
        "feature_count": len(feature_names),
        "base_salary_usd": round(base_salary_usd, 0),
        "models": comparison,
        "global_shap_importance": global_importance,
    }
    (ARTIFACTS_DIR / "salary_metrics.json").write_text(
        json.dumps(metrics_payload, indent=2), encoding="utf-8"
    )
    print(f"Saved salary_model_bundle.joblib + salary_metrics.json in {time.perf_counter() - t0:.1f}s.")


if __name__ == "__main__":
    main()
