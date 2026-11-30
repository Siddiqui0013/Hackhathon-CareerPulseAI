"""
ML Pipeline 04: Unsupervised Job Market Clustering & 2D Career Landscape
- Projects 384-dim job embeddings into 2D via UMAP (cosine metric).
- Evaluates HDBSCAN vs K-Means silhouette sweep on 2D UMAP manifold.
- Auto-names clusters using c-TF-IDF over job titles & canonical skills.
- Saves fitted UMAP transformer (for live 'You Are Here' user projection),
  market_clusters.json, updated jobs_corpus.parquet, and syncs to Supabase.
"""
from __future__ import annotations

import json
from pathlib import Path
import sys
import time

import joblib
import numpy as np
import pandas as pd
from sklearn.cluster import HDBSCAN, KMeans
from sklearn.feature_extraction.text import CountVectorizer
from sklearn.metrics import davies_bouldin_score, silhouette_score
from sqlalchemy import text
import umap

BACKEND_DIR = Path("d:/Hackhathon/backend")
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.database import get_engine

CORPUS_PATH = Path("d:/Hackhathon/ml/data/processed/jobs_corpus.parquet")
ARTIFACTS_DIR = Path("d:/Hackhathon/ml/artifacts")


def name_clusters_ctfidf(df: pd.DataFrame, labels: np.ndarray) -> dict[int, dict]:
    """Class-based TF-IDF (c-TF-IDF) to extract distinguishing skills and readable names per cluster."""
    cluster_ids = sorted(int(c) for c in set(labels) if c >= 0)
    docs_per_cluster = []
    for cid in cluster_ids:
        sub = df[labels == cid]
        tokens = []
        for sks in sub["extracted_skills"]:
            tokens.extend([s.replace(" ", "_") for s in sks])
        docs_per_cluster.append(" ".join(tokens))

    vec = CountVectorizer(lowercase=False, token_pattern=r"[^\s]+")
    tf = vec.fit_transform(docs_per_cluster).toarray().astype(float)
    terms = np.array(vec.get_feature_names_out())

    # c-TF-IDF = tf_norm * log(1 + A / tf_total)
    tf_norm = tf / np.clip(tf.sum(axis=1, keepdims=True), 1.0, None)
    avg_words = float(tf.sum(axis=1).mean())
    idf = np.log(1.0 + avg_words / np.clip(tf.sum(axis=0), 1.0, None))
    ctfidf = tf_norm * idf

    info: dict[int, dict] = {}
    for row_idx, cid in enumerate(cluster_ids):
        sub = df[labels == cid]
        top_idx = np.argsort(-ctfidf[row_idx])[:8]
        top_skills = [terms[j].replace("_", " ") for j in top_idx]
        dominant_family = str(sub["role_family"].value_counts().index[0])
        label = f"{dominant_family} ({top_skills[0]} / {top_skills[1]})" if len(top_skills) >= 2 else dominant_family
        sals = sub["salary_mid"].dropna()
        info[cid] = {
            "cluster_id": cid,
            "label": label,
            "dominant_role_family": dominant_family,
            "job_count": int(len(sub)),
            "median_salary_usd": int(round(float(sals.median()), -2)) if len(sals) else None,
            "top_ctfidf_skills": top_skills,
            "centroid_x": round(float(sub["umap_x"].mean()), 4),
            "centroid_y": round(float(sub["umap_y"].mean()), 4),
        }
    return info


def main() -> None:
    t0 = time.perf_counter()
    df = pd.read_parquet(CORPUS_PATH)
    job_embs = np.load(ARTIFACTS_DIR / "job_embeddings.npy")

    print(f"Fitting 2D UMAP on {len(job_embs)} job embeddings (384-dim -> 2D)...")
    reducer = umap.UMAP(
        n_components=2,
        n_neighbors=25,
        min_dist=0.12,
        metric="cosine",
        random_state=42,
    )
    coords_2d = reducer.fit_transform(job_embs)
    df["umap_x"] = coords_2d[:, 0].astype(float)
    df["umap_y"] = coords_2d[:, 1].astype(float)

    # 1. Evaluate HDBSCAN on UMAP manifold
    hdb = HDBSCAN(min_cluster_size=80, min_samples=15)
    hdb_labels = hdb.fit_predict(coords_2d)
    non_noise = hdb_labels >= 0
    hdb_n_clusters = len(set(hdb_labels[non_noise]))
    hdb_noise_pct = round(float((~non_noise).mean() * 100.0), 2)
    hdb_sil = (
        round(float(silhouette_score(coords_2d[non_noise], hdb_labels[non_noise])), 4)
        if hdb_n_clusters >= 2
        else 0.0
    )
    hdb_db = (
        round(float(davies_bouldin_score(coords_2d[non_noise], hdb_labels[non_noise])), 4)
        if hdb_n_clusters >= 2
        else 9.99
    )
    print(f"  HDBSCAN -> {hdb_n_clusters} clusters, noise={hdb_noise_pct}%, Silhouette={hdb_sil}, DB={hdb_db}")

    # 2. Evaluate K-Means sweep (k = 8, 10, 12, 14)
    kmeans_sweep = {}
    best_km_k = 12
    best_km_sil = -1.0
    best_km_labels = None
    for k in (8, 10, 12, 14):
        km = KMeans(n_clusters=k, n_init=10, random_state=42)
        lbl = km.fit_predict(coords_2d)
        sil = round(float(silhouette_score(coords_2d, lbl)), 4)
        db = round(float(davies_bouldin_score(coords_2d, lbl)), 4)
        kmeans_sweep[f"k={k}"] = {"silhouette": sil, "davies_bouldin": db}
        print(f"  K-Means (k={k:2d}) -> Silhouette={sil}, DB={db}")
        if sil > best_km_sil:
            best_km_sil = sil
            best_km_k = k
            best_km_labels = lbl

    # Choose HDBSCAN if clean (high silhouette & reasonable cluster count), assigning noise to nearest centroid;
    # otherwise use best K-Means partition.
    if hdb_n_clusters >= 6 and hdb_sil >= best_km_sil - 0.03:
        selected_algo = "HDBSCAN_UMAP"
        final_labels = hdb_labels.copy()
        if (~non_noise).any():
            # Assign rare noise points to nearest HDBSCAN cluster centroid
            cids = sorted(set(hdb_labels[non_noise]))
            centroids = np.array([coords_2d[hdb_labels == c].mean(axis=0) for c in cids])
            noise_pts = coords_2d[~non_noise]
            dists = np.linalg.norm(noise_pts[:, None, :] - centroids[None, :, :], axis=2)
            nearest = [cids[i] for i in np.argmin(dists, axis=1)]
            final_labels[~non_noise] = nearest
        final_sil = round(float(silhouette_score(coords_2d, final_labels)), 4)
        final_db = round(float(davies_bouldin_score(coords_2d, final_labels)), 4)
    else:
        selected_algo = f"KMeans_k{best_km_k}_UMAP"
        assert best_km_labels is not None
        final_labels = best_km_labels
        final_sil = best_km_sil
        final_db = kmeans_sweep[f"k={best_km_k}"]["davies_bouldin"]

    cluster_info = name_clusters_ctfidf(df, final_labels)
    df["cluster_id"] = final_labels.astype(int)
    df["cluster_label"] = [cluster_info[int(c)]["label"] for c in final_labels]

    # Persist updated parquet + fitted UMAP reducer + cluster JSON (plus 1200 sampled points for fast UI plot)
    df.to_parquet(CORPUS_PATH, index=False)
    joblib.dump(reducer, ARTIFACTS_DIR / "umap_reducer.joblib", compress=3)

    sample_df = df.sample(n=min(1200, len(df)), random_state=42)
    scatter_points = [
        {
            "external_id": str(r["external_id"]),
            "title": str(r["title"]),
            "company": str(r["company"]),
            "role_family": str(r["role_family"]),
            "seniority": str(r["seniority"]),
            "salary_mid": int(r["salary_mid"]) if pd.notna(r["salary_mid"]) else None,
            "cluster_id": int(r["cluster_id"]),
            "cluster_label": str(r["cluster_label"]),
            "x": round(float(r["umap_x"]), 4),
            "y": round(float(r["umap_y"]), 4),
        }
        for _, r in sample_df.iterrows()
    ]

    clusters_payload = {
        "selected_algorithm": selected_algo,
        "num_clusters": len(cluster_info),
        "metrics": {
            "selected_silhouette": final_sil,
            "selected_davies_bouldin": final_db,
            "hdbscan": {
                "clusters": hdb_n_clusters,
                "noise_pct": hdb_noise_pct,
                "silhouette": hdb_sil,
                "davies_bouldin": hdb_db,
            },
            "kmeans_sweep": kmeans_sweep,
        },
        "clusters": list(cluster_info.values()),
        "scatter_sample": scatter_points,
    }
    (ARTIFACTS_DIR / "market_clusters.json").write_text(
        json.dumps(clusters_payload, indent=2), encoding="utf-8"
    )

    # Sync cluster_id, cluster_label, umap_x, umap_y to Supabase
    engine = get_engine()
    if engine is not None:
        print("Syncing UMAP coordinates & cluster labels to Supabase...")
        batch_size = 500
        rows = df[["external_id", "cluster_id", "cluster_label", "umap_x", "umap_y"]].to_dict("records")
        for start in range(0, len(rows), batch_size):
            batch = rows[start : start + batch_size]
            with engine.begin() as conn:
                conn.execute(
                    text(
                        "UPDATE jobs SET cluster_id = :cluster_id, cluster_label = :cluster_label, "
                        "umap_x = :umap_x, umap_y = :umap_y WHERE external_id = :external_id"
                    ),
                    batch,
                )

    print(
        f"Pipeline 04 complete ({selected_algo}, {len(cluster_info)} clusters, Silhouette={final_sil}) "
        f"in {time.perf_counter() - t0:.1f}s."
    )


if __name__ == "__main__":
    main()
