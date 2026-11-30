from __future__ import annotations

from fastapi import APIRouter
from sqlalchemy import text

from app.core.database import get_engine
from app.services.ml_registry import get_ml_registry

router = APIRouter(prefix="/api/ml-lab", tags=["06. ML Evaluation Lab"])


@router.get("/report")
def get_ml_evaluation_report() -> dict:
    reg = get_ml_registry()
    report = reg.evaluation_report

    # Also read live records from Supabase `ml_evaluations` to prove DB persistence
    db_rows = []
    engine = get_engine()
    if engine is not None:
        try:
            with engine.connect() as conn:
                rows = conn.execute(
                    text(
                        """
                        SELECT model_name, task_type, version, trained_at
                        FROM ml_evaluations
                        ORDER BY id ASC
                        """
                    )
                ).fetchall()
                db_rows = [
                    {
                        "model_name": r[0],
                        "task_type": r[1],
                        "version": r[2],
                        "trained_at": r[3].isoformat() if r[3] else None,
                    }
                    for r in rows
                ]
        except Exception:
            pass

    return {
        "report": report,
        "supabase_evaluations": db_rows,
        "skill_graph_metrics": reg.skill_graph.get("metrics", {}),
    }
