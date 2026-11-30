"""
Syncs the schema, canonical skill taxonomy, and processed jobs corpus into Supabase (PostgreSQL + pgvector).
Run once you have pasted your real DATABASE_URL into d:/Hackhathon/backend/.env:
    uv run python d:/Hackhathon/ml/pipelines/sync_to_supabase.py
"""
from __future__ import annotations

import json
from pathlib import Path
import sys

import pandas as pd
from sqlalchemy.dialects.postgresql import insert as pg_insert

BACKEND_DIR = Path("d:/Hackhathon/backend")
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.config import get_settings
from app.core.database import get_engine, init_supabase_schema
from app.models.entities import Job, Skill
from sqlalchemy.orm import Session

TAXONOMY_PATH = Path("d:/Hackhathon/ml/data/taxonomy/tech_skills.json")
CORPUS_PATH = Path("d:/Hackhathon/ml/data/processed/jobs_corpus.parquet")


def main() -> None:
    settings = get_settings()
    if not settings.is_database_configured:
        print("ERROR: DATABASE_URL in backend/.env still contains placeholder values.")
        print("Paste your Supabase PostgreSQL URI into d:/Hackhathon/backend/.env and re-run.")
        sys.exit(1)

    print("1/3 Applying Supabase PostgreSQL + pgvector schema...")
    init_supabase_schema()
    engine = get_engine()
    assert engine is not None

    print("2/3 Upserting canonical Tech/CS skill taxonomy...")
    taxonomy_data = json.loads(TAXONOMY_PATH.read_text(encoding="utf-8"))
    with Session(engine) as session:
        for item in taxonomy_data["skills"]:
            stmt = (
                pg_insert(Skill)
                .values(
                    canonical_name=item["canonical_name"],
                    category=item["category"],
                    tier=item["tier"],
                    aliases=item["aliases"],
                    prerequisites=item["prerequisites"],
                    estimated_hours=item["estimated_hours"],
                )
                .on_conflict_do_update(
                    index_elements=["canonical_name"],
                    set_={
                        "category": item["category"],
                        "tier": item["tier"],
                        "aliases": item["aliases"],
                        "prerequisites": item["prerequisites"],
                        "estimated_hours": item["estimated_hours"],
                    },
                )
            )
            session.execute(stmt)
        session.commit()
    print(f"    Synced {len(taxonomy_data['skills'])} skills.")

    print("3/3 Upserting processed jobs corpus in batches...")
    df = pd.read_parquet(CORPUS_PATH)
    batch_size = 250
    total = len(df)
    with Session(engine) as session:
        for start in range(0, total, batch_size):
            chunk = df.iloc[start : start + batch_size]
            records = []
            for rec in chunk.to_dict(orient="records"):
                records.append(
                    {
                        "external_id": str(rec["external_id"]),
                        "source": str(rec["source"]),
                        "title": str(rec["title"])[:255],
                        "role_family": str(rec["role_family"])[:100],
                        "company": str(rec["company"])[:180],
                        "location": str(rec["location"])[:180],
                        "remote_type": str(rec["remote_type"])[:40],
                        "seniority": str(rec["seniority"])[:40],
                        "salary_min": int(rec["salary_min"]) if pd.notna(rec["salary_min"]) else None,
                        "salary_max": int(rec["salary_max"]) if pd.notna(rec["salary_max"]) else None,
                        "salary_mid": int(rec["salary_mid"]) if pd.notna(rec["salary_mid"]) else None,
                        "posted_at": rec["posted_at"].to_pydatetime(),
                        "url": str(rec["url"]) if pd.notna(rec["url"]) else None,
                        "description": str(rec["description"]),
                        "extracted_skills": list(rec["extracted_skills"]),
                    }
                )
            stmt = pg_insert(Job).values(records).on_conflict_do_nothing(index_elements=["external_id"])
            session.execute(stmt)
            session.commit()
            print(f"    Synced {min(start + batch_size, total)} / {total} jobs...")

    print("Done! Supabase database is initialized and seeded.")


if __name__ == "__main__":
    main()
