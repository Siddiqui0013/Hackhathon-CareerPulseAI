"""
ML Pipeline 07: Aggregate all ML Evaluation Metrics & Sync to Supabase `ml_evaluations`.
Produces ml/artifacts/ml_evaluation_report.json for the ML Lab UI & academic report.
"""
from __future__ import annotations

from datetime import datetime, timezone
import json
from pathlib import Path
import sys

from sqlalchemy import text

BACKEND_DIR = Path("d:/Hackhathon/backend")
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.database import get_engine

ARTIFACTS_DIR = Path("d:/Hackhathon/ml/artifacts")


def _load(name: str) -> dict:
    p = ARTIFACTS_DIR / name
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else {}


def main() -> None:
    retrieval = _load("retrieval_metrics.json")
    salary = _load("salary_metrics.json")
    clusters = _load("market_clusters.json")
    forecasts = _load("skill_forecasts.json")
    graph = _load("skill_graph.json")

    report = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "version": "v1.0",
        "salary_prediction": salary,
        "retrieval_ranking": retrieval,
        "market_clustering": {
            "selected_algorithm": clusters.get("selected_algorithm"),
            "num_clusters": clusters.get("num_clusters"),
            "metrics": clusters.get("metrics", {}),
        },
        "skill_forecasting": {
            "months_analyzed": forecasts.get("months_analyzed"),
            "skills_tracked": forecasts.get("skills_tracked"),
            "momentum_distribution": forecasts.get("momentum_distribution", {}),
            "evaluation": forecasts.get("evaluation", {}),
        },
        "skill_graph": graph.get("metrics", {}),
    }

    out_path = ARTIFACTS_DIR / "ml_evaluation_report.json"
    out_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(f"Wrote unified ML evaluation report to {out_path}")

    engine = get_engine()
    if engine is None:
        print("[warn] Supabase DATABASE_URL not configured — skipping ml_evaluations sync.")
        return

    records = [
        (
            "LightGBM_Salary_SHAP",
            "Supervised Regression + XAI",
            {
                "models": salary.get("models", {}),
                "training_rows": salary.get("training_rows"),
                "feature_count": salary.get("feature_count"),
            },
            salary.get("global_shap_importance", []),
        ),
        (
            "Hybrid_RRF_BGE_BM25",
            "Information Retrieval",
            retrieval,
            [],
        ),
        (
            str(clusters.get("selected_algorithm", "UMAP_HDBSCAN")),
            "Unsupervised Clustering",
            report["market_clustering"],
            [],
        ),
        (
            "Holt_Damped_Forecaster",
            "Time-Series Forecasting",
            report["skill_forecasting"],
            [],
        ),
        (
            "NetworkX_PMI_PageRank",
            "Graph Analytics",
            report["skill_graph"],
            [],
        ),
    ]

    with engine.begin() as conn:
        conn.execute(text("DELETE FROM ml_evaluations WHERE version = 'v1.0'"))
        for model_name, task_type, metrics_obj, feat_imp in records:
            conn.execute(
                text(
                    "INSERT INTO ml_evaluations (model_name, task_type, version, metrics, feature_importance) "
                    "VALUES (:m, :t, 'v1.0', CAST(:metrics AS jsonb), CAST(:fi AS jsonb))"
                ),
                {
                    "m": model_name,
                    "t": task_type,
                    "metrics": json.dumps(metrics_obj),
                    "fi": json.dumps(feat_imp),
                },
            )
    print(f"Synced {len(records)} ML evaluation benchmarks to Supabase `ml_evaluations`.")


if __name__ == "__main__":
    main()
