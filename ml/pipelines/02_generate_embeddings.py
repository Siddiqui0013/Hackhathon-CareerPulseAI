"""
ML Pipeline 02: Dense Embeddings (FastEmbed ONNX bge-small-en-v1.5, 384-dim)
+ Retrieval Benchmark (BM25 vs Dense vs Hybrid RRF)
+ Batch Sync of 384-dim embeddings to Supabase pgvector.
"""
from __future__ import annotations

import json
import math
from pathlib import Path
import sys
import time

from fastembed import TextEmbedding
import numpy as np
import pandas as pd
from rank_bm25 import BM25Okapi
from sqlalchemy import text

BACKEND_DIR = Path("d:/Hackhathon/backend")
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.config import get_settings
from app.core.database import get_engine

TAXONOMY_PATH = Path("d:/Hackhathon/ml/data/taxonomy/tech_skills.json")
CORPUS_PATH = Path("d:/Hackhathon/ml/data/processed/jobs_corpus.parquet")
ARTIFACTS_DIR = Path("d:/Hackhathon/ml/artifacts")
MODEL_NAME = "BAAI/bge-small-en-v1.5"


def _tokenize(s: str) -> list[str]:
    return [tok for tok in s.lower().replace("/", " ").replace(",", " ").split() if len(tok) > 1]


def _ndcg_at_k(relevances: list[float], k: int = 10) -> float:
    rel = relevances[:k]
    dcg = sum(r / math.log2(i + 2) for i, r in enumerate(rel))
    ideal = sorted(rel, reverse=True)
    idcg = sum(r / math.log2(i + 2) for i, r in enumerate(ideal))
    return dcg / idcg if idcg > 0 else 0.0


def evaluate_retrieval(
    df: pd.DataFrame,
    job_embeddings: np.ndarray,
    embedder: TextEmbedding,
) -> dict:
    """Evaluates BM25-only vs Dense-only vs Hybrid RRF across all 12 role families."""
    corpus_tokens = [
        _tokenize(f"{row['title']} {row['role_family']} {' '.join(row['extracted_skills'])}")
        for _, row in df.iterrows()
    ]
    bm25 = BM25Okapi(corpus_tokens)

    # Construct 24 realistic candidate profile queries (2 per role family)
    queries: list[tuple[str, str, set[str]]] = []
    for role_family, grp in df.groupby("role_family"):
        all_sk = pd.Series([s for sks in grp["extracted_skills"] for s in sks]).value_counts()
        top_skills = list(all_sk.head(6).index)
        mid_skills = list(all_sk.iloc[2:8].index) if len(all_sk) >= 8 else top_skills
        queries.append(
            (
                str(role_family),
                f"{role_family} specialist experienced in {', '.join(top_skills)}",
                set(top_skills),
            )
        )
        queries.append(
            (
                str(role_family),
                f"Senior {role_family} building production systems with {', '.join(mid_skills)}",
                set(mid_skills),
            )
        )

    role_families = df["role_family"].to_numpy()
    job_skill_sets = [set(s) for s in df["extracted_skills"]]

    def _score_ranking(indices: np.ndarray, target_role: str, q_skills: set[str]) -> tuple[float, float, float]:
        # Graded relevance: 2 if exact role_family & >=3 skills match, 1 if role_family OR >=3 skills, else 0
        rels = []
        binary_hits = []
        for idx in indices[:10]:
            overlap = len(job_skill_sets[idx] & q_skills)
            same_role = role_families[idx] == target_role
            if same_role and overlap >= 3:
                rels.append(2.0)
                binary_hits.append(1.0)
            elif same_role or overlap >= 3:
                rels.append(1.0)
                binary_hits.append(1.0)
            else:
                rels.append(0.0)
                binary_hits.append(0.0)
        p10 = sum(binary_hits) / 10.0
        mrr = next((1.0 / (i + 1) for i, h in enumerate(binary_hits) if h > 0), 0.0)
        ndcg = _ndcg_at_k(rels, 10)
        return p10, mrr, ndcg

    metrics_acc = {
        "BM25_Lexical": {"p10": [], "mrr": [], "ndcg10": []},
        "Dense_BGE_Small": {"p10": [], "mrr": [], "ndcg10": []},
        "Hybrid_RRF": {"p10": [], "mrr": [], "ndcg10": []},
    }

    q_texts = [q[1] for q in queries]
    q_embs = np.array(list(embedder.embed(q_texts)), dtype=np.float32)
    q_embs = q_embs / np.clip(np.linalg.norm(q_embs, axis=1, keepdims=True), 1e-8, None)

    for i, (target_role, q_text, q_skills) in enumerate(queries):
        bm25_scores = bm25.get_scores(_tokenize(q_text))
        bm25_top = np.argsort(-bm25_scores)[:100]

        dense_scores = job_embeddings @ q_embs[i]
        dense_top = np.argsort(-dense_scores)[:100]

        # Reciprocal Rank Fusion (k=60)
        rrf: dict[int, float] = {}
        for rank, idx in enumerate(dense_top):
            rrf[int(idx)] = rrf.get(int(idx), 0.0) + 1.2 / (60.0 + rank + 1)
        for rank, idx in enumerate(bm25_top):
            rrf[int(idx)] = rrf.get(int(idx), 0.0) + 1.0 / (60.0 + rank + 1)
        hybrid_top = np.array([idx for idx, _ in sorted(rrf.items(), key=lambda x: -x[1])[:100]])

        for name, ranking in [
            ("BM25_Lexical", bm25_top),
            ("Dense_BGE_Small", dense_top),
            ("Hybrid_RRF", hybrid_top),
        ]:
            p10, mrr, ndcg = _score_ranking(ranking, target_role, q_skills)
            metrics_acc[name]["p10"].append(p10)
            metrics_acc[name]["mrr"].append(mrr)
            metrics_acc[name]["ndcg10"].append(ndcg)

    summary = {}
    for name, vals in metrics_acc.items():
        summary[name] = {
            "precision_at_10": round(float(np.mean(vals["p10"])), 4),
            "mrr": round(float(np.mean(vals["mrr"])), 4),
            "ndcg_at_10": round(float(np.mean(vals["ndcg10"])), 4),
        }
    return {
        "embedding_model": MODEL_NAME,
        "embedding_dim": int(job_embeddings.shape[1]),
        "num_queries": len(queries),
        "corpus_size": int(len(df)),
        "methods": summary,
    }


def sync_embeddings_to_supabase(
    skills_list: list[dict],
    skill_embeddings: np.ndarray,
    external_ids: list[str],
    job_embeddings: np.ndarray,
) -> bool:
    engine = get_engine()
    if engine is None:
        print("[warn] Supabase DATABASE_URL not configured — skipping pgvector sync.")
        return False

    print("Syncing 175 skill embeddings to Supabase pgvector...")
    with engine.begin() as conn:
        for item, vec in zip(skills_list, skill_embeddings):
            vec_str = "[" + ",".join(f"{x:.6f}" for x in vec.tolist()) + "]"
            conn.execute(
                text("UPDATE skills SET embedding = CAST(:emb AS vector) WHERE canonical_name = :name"),
                {"emb": vec_str, "name": item["canonical_name"]},
            )

    print(f"Syncing {len(external_ids)} job embeddings to Supabase pgvector in batches...")
    batch_size = 200
    for start in range(0, len(external_ids), batch_size):
        end = min(start + batch_size, len(external_ids))
        batch_params = [
            {
                "eid": external_ids[i],
                "emb": "[" + ",".join(f"{x:.5f}" for x in job_embeddings[i].tolist()) + "]",
            }
            for i in range(start, end)
        ]
        with engine.begin() as conn:
            conn.execute(
                text(
                    "UPDATE jobs SET embedding = CAST(:emb AS vector) WHERE external_id = :eid"
                ),
                batch_params,
            )
        if end % 1000 == 0 or end == len(external_ids):
            print(f"    Synced {end} / {len(external_ids)} job vectors...")
    return True


def main() -> None:
    t0 = time.perf_counter()
    settings = get_settings()
    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    cache_dir = Path(settings.fastembed_cache_path)
    cache_dir.mkdir(parents=True, exist_ok=True)

    print(f"Loading FastEmbed ONNX model '{MODEL_NAME}' (cache: {cache_dir})...")
    embedder = TextEmbedding(model_name=MODEL_NAME, cache_dir=str(cache_dir))

    # 1. Embed canonical skills
    tax_data = json.loads(TAXONOMY_PATH.read_text(encoding="utf-8"))
    skills_list = tax_data["skills"]
    skill_texts = [
        f"{s['canonical_name']} ({s['category']}, {s['tier']}). Aliases: {', '.join(s.get('aliases', []))}."
        for s in skills_list
    ]
    print(f"Encoding {len(skill_texts)} canonical skills...")
    skill_embs = np.array(list(embedder.embed(skill_texts, batch_size=64)), dtype=np.float32)
    skill_embs = skill_embs / np.clip(np.linalg.norm(skill_embs, axis=1, keepdims=True), 1e-8, None)

    np.save(ARTIFACTS_DIR / "skill_embeddings.npy", skill_embs)
    (ARTIFACTS_DIR / "skill_names.json").write_text(
        json.dumps([s["canonical_name"] for s in skills_list], indent=2), encoding="utf-8"
    )

    # 2. Embed job corpus
    df = pd.read_parquet(CORPUS_PATH)
    job_texts = [
        f"{row['title']} | {row['role_family']} | {row['seniority']} | {row['remote_type']} | "
        f"Skills: {', '.join(row['extracted_skills'])}. {str(row['description'])[:320]}"
        for _, row in df.iterrows()
    ]
    print(f"Encoding {len(job_texts)} jobs on CPU via ONNX Runtime...")
    job_embs = np.array(list(embedder.embed(job_texts, batch_size=64)), dtype=np.float32)
    job_embs = job_embs / np.clip(np.linalg.norm(job_embs, axis=1, keepdims=True), 1e-8, None)

    np.save(ARTIFACTS_DIR / "job_embeddings.npy", job_embs)
    external_ids = df["external_id"].astype(str).tolist()
    (ARTIFACTS_DIR / "job_external_ids.json").write_text(json.dumps(external_ids), encoding="utf-8")

    # 3. Retrieval evaluation benchmark
    print("Running BM25 vs Dense vs Hybrid RRF retrieval benchmark...")
    retrieval_metrics = evaluate_retrieval(df, job_embs, embedder)
    (ARTIFACTS_DIR / "retrieval_metrics.json").write_text(
        json.dumps(retrieval_metrics, indent=2), encoding="utf-8"
    )
    print("Retrieval Benchmark:", json.dumps(retrieval_metrics["methods"], indent=2))

    # 4. Sync vectors to Supabase pgvector
    sync_embeddings_to_supabase(skills_list, skill_embs, external_ids, job_embs)

    elapsed = time.perf_counter() - t0
    print(f"Pipeline 02 complete in {elapsed:.1f}s.")


if __name__ == "__main__":
    main()
