"""
Module 03: Intelligent Job Matching Service
Two-stage Hybrid Retrieval + Explainable Multi-Factor Scoring:
- Stage 1: Supabase pgvector HNSW dense cosine search + BM25 lexical search -> Reciprocal Rank Fusion (RRF).
- Stage 2: IDF-weighted canonical skill overlap + seniority alignment + work-mode/salary fit
  with matched/missing skills and natural-language match rationale.
"""
from __future__ import annotations

from typing import Any

import numpy as np
from sqlalchemy import text

from app.core.database import get_engine
from app.services.ml_registry import SENIORITY_MAP, _tokenize, get_ml_registry


def _retrieve_pgvector_candidates(vec: np.ndarray, limit: int = 80) -> list[tuple[str, float]]:
    """Queries Supabase pgvector HNSW index directly for top dense matches."""
    engine = get_engine()
    if engine is None:
        return []
    vec_str = "[" + ",".join(f"{x:.5f}" for x in vec.tolist()) + "]"
    try:
        with engine.connect() as conn:
            rows = conn.execute(
                text(
                    """
                    SELECT external_id, (1.0 - (embedding <=> CAST(:v AS vector))) AS sim
                    FROM jobs
                    WHERE embedding IS NOT NULL
                    ORDER BY embedding <=> CAST(:v AS vector)
                    LIMIT :lim
                    """
                ),
                {"v": vec_str, "lim": limit},
            ).fetchall()
        return [(str(r[0]), float(r[1])) for r in rows]
    except Exception:
        return []


def match_jobs_for_profile(
    *,
    skills: list[str],
    target_role: str = "",
    seniority: str = "Mid",
    remote_preference: str | None = None,
    min_salary: int | None = None,
    role_family_filter: str | None = None,
    query_text: str = "",
    limit: int = 20,
) -> dict[str, Any]:
    reg = get_ml_registry()
    df = reg.jobs_df
    idf_map = reg.skill_idf

    candidate_skills = set(skills)
    profile_query = (
        f"{target_role} {seniority} {query_text} Skills: {', '.join(skills)}"
    ).strip()

    # Stage 1A: Dense semantic retrieval (Supabase pgvector HNSW primary, local numpy fallback)
    q_vec = reg.embed_text(profile_query)
    pg_hits = _retrieve_pgvector_candidates(q_vec, limit=100)
    retrieval_engine = "supabase_pgvector_hnsw + bm25_rrf"

    ext_to_idx = {str(eid): idx for idx, eid in enumerate(df["external_id"])}
    dense_sim_by_idx: dict[int, float] = {}

    if pg_hits:
        dense_ranked = []
        for eid, sim in pg_hits:
            idx = ext_to_idx.get(eid)
            if idx is not None:
                dense_ranked.append(idx)
                dense_sim_by_idx[idx] = sim
    else:
        retrieval_engine = "local_cosine + bm25_rrf"
        all_sims = reg.job_embeddings @ q_vec
        dense_ranked = np.argsort(-all_sims)[:100].tolist()
        for idx in dense_ranked:
            dense_sim_by_idx[int(idx)] = float(all_sims[idx])

    # Stage 1B: BM25 sparse lexical retrieval
    bm25_scores = reg.bm25.get_scores(_tokenize(profile_query))
    bm25_ranked = np.argsort(-bm25_scores)[:100].tolist()

    # Stage 1C: Reciprocal Rank Fusion (RRF, k=60)
    rrf_scores: dict[int, float] = {}
    for rank, idx in enumerate(dense_ranked):
        rrf_scores[idx] = rrf_scores.get(idx, 0.0) + 1.25 / (60.0 + rank + 1)
    for rank, idx in enumerate(bm25_ranked):
        rrf_scores[idx] = rrf_scores.get(idx, 0.0) + 1.0 / (60.0 + rank + 1)

    candidate_indices = [idx for idx, _ in sorted(rrf_scores.items(), key=lambda x: -x[1])[:120]]

    # Precompute dense cosine for BM25-only candidates
    all_embs = reg.job_embeddings
    user_sen_ord = SENIORITY_MAP.get(seniority, 1)

    results = []
    for idx in candidate_indices:
        row = df.iloc[idx]
        if role_family_filter and str(row["role_family"]).lower() != role_family_filter.lower():
            continue
        if remote_preference and remote_preference.lower() != "any":
            if remote_preference.lower() not in str(row["remote_type"]).lower():
                continue
        sal_mid = int(row["salary_mid"]) if row["salary_mid"] == row["salary_mid"] and row["salary_mid"] is not None else None
        if min_salary and (sal_mid is None or sal_mid < min_salary):
            continue

        # 1. Semantic relevance (0-100)
        cos_sim = dense_sim_by_idx.get(idx)
        if cos_sim is None:
            cos_sim = float(all_embs[idx] @ q_vec)
        # Rescale typical bge-small cosine [0.40, 0.85] -> [20, 100]
        semantic_score = float(np.clip((cos_sim - 0.35) / 0.45 * 100.0, 10.0, 100.0))

        # 2. IDF-weighted canonical skill overlap (0-100)
        job_skills = list(row["extracted_skills"])
        job_skill_set = set(job_skills)
        matched = sorted(job_skill_set & candidate_skills)
        missing = sorted(job_skill_set - candidate_skills)
        if job_skill_set:
            total_w = sum(idf_map.get(s, 1.5) for s in job_skill_set)
            matched_w = sum(idf_map.get(s, 1.5) for s in matched)
            skill_score = (matched_w / max(total_w, 1e-6)) * 100.0
        else:
            skill_score = semantic_score * 0.7

        # 3. Seniority alignment (0-100)
        job_sen = str(row["seniority"])
        sen_diff = abs(user_sen_ord - SENIORITY_MAP.get(job_sen, 1))
        seniority_score = {0: 100.0, 1: 72.0, 2: 40.0}.get(sen_diff, 20.0)

        # 4. Preference & Role Alignment (0-100)
        pref_score = 80.0
        if target_role and target_role.lower() in str(row["role_family"]).lower():
            pref_score += 20.0
        if remote_preference and remote_preference.lower() in str(row["remote_type"]).lower():
            pref_score = min(100.0, pref_score + 10.0)

        composite = round(
            0.40 * semantic_score + 0.35 * skill_score + 0.15 * seniority_score + 0.10 * pref_score,
            1,
        )

        # Build concise explanation
        top_matched = ", ".join(matched[:4]) if matched else "semantic role alignment"
        if missing:
            gap_note = f"Add {', '.join(missing[:2])} to strengthen candidacy."
        else:
            gap_note = "You cover 100% of listed technical skills!"

        results.append(
            {
                "external_id": str(row["external_id"]),
                "source": str(row["source"]),
                "title": str(row["title"]),
                "company": str(row["company"]),
                "role_family": str(row["role_family"]),
                "location": str(row["location"]),
                "remote_type": str(row["remote_type"]),
                "seniority": job_sen,
                "salary_min": int(row["salary_min"]) if row["salary_min"] == row["salary_min"] and row["salary_min"] is not None else None,
                "salary_max": int(row["salary_max"]) if row["salary_max"] == row["salary_max"] and row["salary_max"] is not None else None,
                "salary_mid": sal_mid,
                "posted_at": str(row["posted_at"])[:10],
                "url": str(row["url"]) if row["url"] else None,
                "cluster_label": str(row["cluster_label"]) if row.get("cluster_label") else None,
                "match_score": composite,
                "score_breakdown": {
                    "semantic": round(semantic_score, 1),
                    "skill_overlap": round(skill_score, 1),
                    "seniority_fit": round(seniority_score, 1),
                    "preference_fit": round(pref_score, 1),
                    "raw_cosine": round(cos_sim, 4),
                },
                "matched_skills": matched,
                "missing_skills": missing,
                "explanation": f"Strong fit via {top_matched}. {gap_note}",
            }
        )

    results.sort(key=lambda x: -x["match_score"])
    return {
        "retrieval_engine": retrieval_engine,
        "total_candidates_scored": len(results),
        "matches": results[:limit],
    }
