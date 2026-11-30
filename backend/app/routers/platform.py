from pathlib import Path
from fastapi import APIRouter
from app.core.config import get_settings
from app.services.taxonomy import get_taxonomy_service

router = APIRouter(prefix="/api", tags=["Platform"])


@router.get("/taxonomy")
def get_skill_taxonomy(category: str | None = None, search: str | None = None) -> dict:
    svc = get_taxonomy_service()
    skills = svc.skills
    if category:
        skills = [s for s in skills if s["category"].lower() == category.lower()]
    if search:
        q = search.lower()
        skills = [
            s
            for s in skills
            if q in s["canonical_name"].lower()
            or any(q in a.lower() for a in s.get("aliases", []))
        ]
    return {
        "summary": svc.summary(),
        "count": len(skills),
        "skills": skills,
    }


@router.get("/dataset/status")
def get_dataset_status() -> dict:
    settings = get_settings()
    processed_path = Path(settings.ml_data_dir) / "processed" / "jobs_corpus.parquet"
    summary_path = Path(settings.ml_data_dir) / "processed" / "ingestion_summary.json"
    artifacts_dir = Path(settings.ml_artifacts_dir)
    artifacts = [p.name for p in artifacts_dir.glob("*") if p.is_file()] if artifacts_dir.exists() else []
    summary = {}
    if summary_path.exists():
        import json
        summary = json.loads(summary_path.read_text(encoding="utf-8"))
    return {
        "corpus_ready": processed_path.exists(),
        "corpus_path": str(processed_path),
        "ingestion_summary": summary,
        "ml_artifacts": sorted(artifacts),
    }
