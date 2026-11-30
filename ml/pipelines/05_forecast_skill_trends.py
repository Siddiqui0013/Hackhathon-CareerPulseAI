"""
ML Pipeline 05: Time-Series Skill Demand Forecasting
- Aggregates monthly skill demand share (%) over the 24-month historical timeline.
- Benchmarks Holt's Linear Trend Exponential Smoothing (statsmodels) vs Naive Last-Value
  on an 18-month train / 6-month holdout split (MAE & RMSE in percentage points).
- Generates 6-month forward forecasts with 95% confidence bands and classifies skills as
  Emerging, Rising, Stable, or Cooling.
- Saves ml/artifacts/skill_forecasts.json.
"""
from __future__ import annotations

import json
from pathlib import Path
import time
import warnings

import numpy as np
import pandas as pd
from sklearn.linear_model import Ridge
from statsmodels.tsa.holtwinters import Holt

warnings.filterwarnings("ignore")

CORPUS_PATH = Path("d:/Hackhathon/ml/data/processed/jobs_corpus.parquet")
ARTIFACTS_DIR = Path("d:/Hackhathon/ml/artifacts")


def _fit_holt_forecast(series: np.ndarray, horizon: int = 6) -> tuple[np.ndarray, np.ndarray]:
    """Fits damped Holt linear trend; falls back to Ridge linear extrapolation if series is flat."""
    try:
        model = Holt(series, damped_trend=True, initialization_method="estimated")
        fit = model.fit(optimized=True)
        fc = np.clip(fit.forecast(horizon), 0.0, 100.0)
        resid_std = float(np.std(series - fit.fittedvalues)) if len(series) > 3 else 0.5
        return fc, np.array([resid_std * (1.0 + 0.15 * h) for h in range(1, horizon + 1)])
    except Exception:
        t = np.arange(len(series)).reshape(-1, 1)
        reg = Ridge(alpha=1.0).fit(t, series)
        t_fut = np.arange(len(series), len(series) + horizon).reshape(-1, 1)
        fc = np.clip(reg.predict(t_fut), 0.0, 100.0)
        resid_std = float(np.std(series - reg.predict(t)))
        return fc, np.array([resid_std * (1.0 + 0.15 * h) for h in range(1, horizon + 1)])


def main() -> None:
    t0 = time.perf_counter()
    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    df = pd.read_parquet(CORPUS_PATH)
    df["posted_at"] = pd.to_datetime(df["posted_at"], utc=True)
    df["ym"] = df["posted_at"].dt.tz_localize(None).dt.to_period("M")

    # Keep complete monthly buckets with >= 40 jobs (avoids partial boundary-month edge distortion)
    month_counts = df.groupby("ym").size().sort_index()
    valid_months = month_counts[month_counts >= 40].index.tolist()
    df_m = df[df["ym"].isin(valid_months)].copy()
    month_totals = df_m.groupby("ym").size().reindex(valid_months)
    month_labels = [str(m) for m in valid_months]

    # Build monthly share (%) per skill for skills with >= 40 total mentions
    skill_totals = pd.Series([s for sks in df_m["extracted_skills"] for s in sks]).value_counts()
    tracked_skills = skill_totals[skill_totals >= 40].index.tolist()

    # Pre-explode skills once for fast aggregation
    exploded = df_m[["ym", "extracted_skills"]].explode("extracted_skills")
    piv = (
        exploded.groupby(["ym", "extracted_skills"])
        .size()
        .unstack(fill_value=0)
        .reindex(valid_months, fill_value=0)
    )
    shares_df = piv[tracked_skills].div(month_totals, axis=0) * 100.0

    # Future 6 month labels
    last_period = valid_months[-1]
    future_labels = [str(last_period + i) for i in range(1, 7)]

    holt_maes, naive_maes = [], []
    holt_rmses, naive_rmses = [], []
    skill_records = []

    for sk in tracked_skills:
        vals = shares_df[sk].to_numpy(dtype=float)

        # Backtest on last 6 months (if >= 14 months available)
        if len(vals) >= 14:
            tr, te = vals[:-6], vals[-6:]
            fc_bt, _ = _fit_holt_forecast(tr, horizon=6)
            naive_bt = np.full(6, tr[-1])
            holt_maes.append(float(np.mean(np.abs(te - fc_bt))))
            naive_maes.append(float(np.mean(np.abs(te - naive_bt))))
            holt_rmses.append(float(np.sqrt(np.mean((te - fc_bt) ** 2))))
            naive_rmses.append(float(np.sqrt(np.mean((te - naive_bt) ** 2))))

        # Full-history 6-month forward forecast
        fc_6m, se_6m = _fit_holt_forecast(vals, horizon=6)
        ci_low = np.clip(fc_6m - 1.96 * se_6m, 0.0, 100.0)
        ci_high = np.clip(fc_6m + 1.96 * se_6m, 0.0, 100.0)

        # Momentum calculation: compare recent 6 months vs earliest 6 months + Ridge slope
        early_avg = float(np.mean(vals[:6])) if len(vals) >= 6 else float(vals[0])
        recent_avg = float(np.mean(vals[-6:])) if len(vals) >= 6 else float(vals[-1])
        projected_avg = float(np.mean(fc_6m))
        growth_pct = ((recent_avg - early_avg) / max(early_avg, 0.5)) * 100.0

        t_idx = np.arange(len(vals)).reshape(-1, 1)
        slope_per_year = float(Ridge(alpha=1.0).fit(t_idx, vals).coef_[0] * 12.0)

        if growth_pct >= 30.0 or (slope_per_year >= 1.8 and growth_pct >= 18.0):
            momentum = "Emerging"
        elif growth_pct >= 10.0 or slope_per_year >= 0.7:
            momentum = "Rising"
        elif growth_pct <= -12.0 or slope_per_year <= -0.8:
            momentum = "Cooling"
        else:
            momentum = "Stable"

        skill_records.append(
            {
                "skill": sk,
                "total_mentions": int(skill_totals[sk]),
                "current_share_pct": round(recent_avg, 2),
                "projected_6m_share_pct": round(projected_avg, 2),
                "yoy_growth_pct": round(growth_pct, 1),
                "annual_slope_pp": round(slope_per_year, 2),
                "momentum": momentum,
                "history": [
                    {"month": m, "share_pct": round(float(v), 2)}
                    for m, v in zip(month_labels, vals)
                ],
                "forecast": [
                    {
                        "month": m,
                        "share_pct": round(float(f), 2),
                        "ci_low": round(float(lo), 2),
                        "ci_high": round(float(hi), 2),
                    }
                    for m, f, lo, hi in zip(future_labels, fc_6m, ci_low, ci_high)
                ],
            }
        )

    skill_records.sort(key=lambda x: -x["yoy_growth_pct"])

    holt_mae = round(float(np.mean(holt_maes)), 3) if holt_maes else 0.0
    naive_mae = round(float(np.mean(naive_maes)), 3) if naive_maes else 0.0
    holt_rmse = round(float(np.mean(holt_rmses)), 3) if holt_rmses else 0.0
    naive_rmse = round(float(np.mean(naive_rmses)), 3) if naive_rmses else 0.0
    mae_improvement_pct = (
        round(((naive_mae - holt_mae) / max(naive_mae, 1e-6)) * 100.0, 2)
        if naive_mae > 0
        else 0.0
    )

    momentum_counts = pd.Series([r["momentum"] for r in skill_records]).value_counts().to_dict()

    payload = {
        "months_analyzed": len(month_labels),
        "horizon_months": 6,
        "skills_tracked": len(skill_records),
        "momentum_distribution": {str(k): int(v) for k, v in momentum_counts.items()},
        "evaluation": {
            "backtest_window": "18m train -> 6m holdout",
            "holt_damped_mae_pp": holt_mae,
            "naive_baseline_mae_pp": naive_mae,
            "holt_damped_rmse_pp": holt_rmse,
            "naive_baseline_rmse_pp": naive_rmse,
            "mae_improvement_vs_naive_pct": mae_improvement_pct,
        },
        "skills": skill_records,
    }
    (ARTIFACTS_DIR / "skill_forecasts.json").write_text(
        json.dumps(payload, indent=2), encoding="utf-8"
    )
    print(
        f"Pipeline 05 complete: {len(skill_records)} skills forecasted | "
        f"Holt MAE={holt_mae}pp vs Naive={naive_mae}pp ({mae_improvement_pct:+.1f}%) | "
        f"Momentum={momentum_counts} in {time.perf_counter() - t0:.1f}s."
    )


if __name__ == "__main__":
    main()
