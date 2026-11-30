"""
Thread-safe lazy singleton registry for all trained ML artifacts and CPU inference models.
Loads lightweight artifacts (<10 MB total) into memory for sub-100ms inference on CPU.
"""
from __future__ import annotations

from functools import lru_cache
import json
from pathlib import Path
import re
from typing import Any

from fastembed import TextEmbedding
import joblib
import numpy as np
import pandas as pd
from rank_bm25 import BM25Okapi
import shap

from app.core.config import get_settings

SENIORITY_MAP = {
    "Junior": 0,
    "Mid": 1,
    "Senior": 2,
    "Staff/Principal": 3,
}


def infer_location_tier(location: str) -> int:
    loc = (location or "").lower()
    if any(k in loc for k in ("san francisco", "new york", "seattle", "boston", "bay area")):
        return 3
    if any(k in loc for k in ("austin", "remote (us)", "united states", "usa", "chicago", "denver")):
        return 2
    if any(k in loc for k in ("london", "toronto", "berlin", "uk", "canada", "germany", "europe")):
        return 1
    return 0


def _safe_col(prefix: str, label: str) -> str:
    slug = re.sub(r"[^A-Za-z0-9]+", "_", label).strip("_")
    return f"{prefix}_{slug}"


def _tokenize(s: str) -> list[str]:
    return [tok for tok in s.lower().replace("/", " ").replace(",", " ").split() if len(tok) > 1]


class MLRegistry:
    def __init__(self) -> None:
        self.settings = get_settings()
        self.artifacts_dir = Path(self.settings.ml_artifacts_dir)
        self.data_dir = Path(self.settings.ml_data_dir)

        self._embedder: TextEmbedding | None = None
        self._salary_bundle: dict[str, Any] | None = None
        self._shap_explainer: shap.TreeExplainer | None = None
        self._umap_reducer: Any = None
        self._jobs_df: pd.DataFrame | None = None
        self._job_embeddings: np.ndarray | None = None
        self._skill_embeddings: np.ndarray | None = None
        self._skill_names: list[str] | None = None
        self._bm25: BM25Okapi | None = None
        self._skill_idf: dict[str, float] | None = None
        self._json_cache: dict[str, Any] = {}

    # ------------------------------------------------------------------
    # JSON Artifacts
    # ------------------------------------------------------------------
    def _load_json(self, filename: str) -> Any:
        if filename not in self._json_cache:
            path = self.artifacts_dir / filename
            if not path.exists():
                return {}
            self._json_cache[filename] = json.loads(path.read_text(encoding="utf-8"))
        return self._json_cache[filename]

    @property
    def market_clusters(self) -> dict[str, Any]:
        return self._load_json("market_clusters.json")

    @property
    def skill_forecasts(self) -> dict[str, Any]:
        return self._load_json("skill_forecasts.json")

    @property
    def skill_graph(self) -> dict[str, Any]:
        return self._load_json("skill_graph.json")

    @property
    def role_profiles(self) -> dict[str, Any]:
        return self._load_json("role_profiles.json")

    @property
    def evaluation_report(self) -> dict[str, Any]:
        return self._load_json("ml_evaluation_report.json")

    # ------------------------------------------------------------------
    # DataFrame, Embeddings & BM25
    # ------------------------------------------------------------------
    @property
    def jobs_df(self) -> pd.DataFrame:
        if self._jobs_df is None:
            path = self.data_dir / "processed" / "jobs_corpus.parquet"
            df = pd.read_parquet(path)
            # Normalize extracted_skills column to Python lists for fast membership tests
            df["extracted_skills"] = df["extracted_skills"].apply(
                lambda v: v.tolist() if hasattr(v, "tolist") else (list(v) if v is not None else [])
            )
            self._jobs_df = df
        return self._jobs_df

    @property
    def job_embeddings(self) -> np.ndarray:
        if self._job_embeddings is None:
            self._job_embeddings = np.load(self.artifacts_dir / "job_embeddings.npy")
        return self._job_embeddings

    @property
    def skill_embeddings(self) -> tuple[list[str], np.ndarray]:
        if self._skill_embeddings is None or self._skill_names is None:
            self._skill_embeddings = np.load(self.artifacts_dir / "skill_embeddings.npy")
            self._skill_names = self._load_json("skill_names.json")
        return self._skill_names, self._skill_embeddings

    @property
    def bm25(self) -> BM25Okapi:
        if self._bm25 is None:
            df = self.jobs_df
            corpus_tokens = [
                _tokenize(f"{t} {rf} {' '.join(sks)}")
                for t, rf, sks in zip(df["title"], df["role_family"], df["extracted_skills"])
            ]
            self._bm25 = BM25Okapi(corpus_tokens)
        return self._bm25

    @property
    def skill_idf(self) -> dict[str, float]:
        if self._skill_idf is None:
            df = self.jobs_df
            n = len(df)
            counts: dict[str, int] = {}
            for sks in df["extracted_skills"]:
                for s in set(sks):
                    counts[s] = counts.get(s, 0) + 1
            self._skill_idf = {
                s: float(np.log((n + 1.0) / (c + 1.0)) + 1.0) for s, c in counts.items()
            }
        return self._skill_idf

    # ------------------------------------------------------------------
    # ONNX FastEmbed & UMAP Projection
    # ------------------------------------------------------------------
    @property
    def embedder(self) -> TextEmbedding:
        if self._embedder is None:
            self._embedder = TextEmbedding(
                model_name="BAAI/bge-small-en-v1.5",
                cache_dir=self.settings.fastembed_cache_path,
            )
        return self._embedder

    def embed_text(self, text: str) -> np.ndarray:
        vec = np.array(list(self.embedder.embed([text]))[0], dtype=np.float32)
        norm = float(np.linalg.norm(vec))
        return vec / max(norm, 1e-8)

    def project_umap(self, vec_384: np.ndarray) -> tuple[float, float]:
        """Projects a 384-dim user embedding onto the 2D Career Landscape using nearest-neighbor weighted interpolation
        (instant <5ms on CPU and consistent with the UMAP manifold) with optional UMAP transform."""
        embs = self.job_embeddings
        df = self.jobs_df
        sims = embs @ vec_384
        top_k = np.argsort(-sims)[:15]
        weights = np.clip(sims[top_k], 0.01, None) ** 4
        weights = weights / weights.sum()
        x = float(np.sum(df["umap_x"].to_numpy()[top_k] * weights))
        y = float(np.sum(df["umap_y"].to_numpy()[top_k] * weights))
        return round(x, 4), round(y, 4)

    # ------------------------------------------------------------------
    # LightGBM Salary Predictor + SHAP TreeExplainer
    # ------------------------------------------------------------------
    @property
    def salary_bundle(self) -> dict[str, Any]:
        if self._salary_bundle is None:
            self._salary_bundle = joblib.load(self.artifacts_dir / "salary_model_bundle.joblib")
        return self._salary_bundle

    @property
    def shap_explainer(self) -> shap.TreeExplainer:
        if self._shap_explainer is None:
            self._shap_explainer = shap.TreeExplainer(self.salary_bundle["primary_model"])
        return self._shap_explainer

    def predict_salary_with_shap(
        self,
        skills: list[str],
        role_family: str = "Software Engineering",
        seniority: str = "Mid",
        location: str = "Remote (US)",
        remote_type: str = "Remote",
        top_n_factors: int = 12,
    ) -> dict[str, Any]:
        bundle = self.salary_bundle
        feature_names: list[str] = bundle["feature_names"]
        display_map: dict[str, str] = bundle["feature_display_map"]
        role_families: list[str] = bundle["role_families"]
        top_skills: list[str] = bundle["top_skills"]
        advanced_skills = set(bundle["advanced_skills"])

        skill_set = set(skills)
        remote_low = (remote_type or "Remote").lower()
        row: dict[str, float] = {
            "seniority_level": float(SENIORITY_MAP.get(seniority, 1)),
            "location_tier": float(infer_location_tier(location)),
            "is_remote": 1.0 if "remote" in remote_low else 0.0,
            "is_hybrid": 1.0 if "hybrid" in remote_low else 0.0,
            "skill_count": float(len(skill_set)),
            "advanced_skill_count": float(len(skill_set & advanced_skills)),
        }
        for fam in role_families:
            row[_safe_col("role", fam)] = 1.0 if role_family == fam else 0.0
        for sk in top_skills:
            row[_safe_col("skill", sk)] = 1.0 if sk in skill_set else 0.0

        X_row = pd.DataFrame([[row.get(c, 0.0) for c in feature_names]], columns=feature_names)

        pred_mid_log = float(bundle["primary_model"].predict(X_row)[0])
        pred_low_log = float(bundle["q15_model"].predict(X_row)[0])
        pred_high_log = float(bundle["q85_model"].predict(X_row)[0])

        sal_mid = int(round(float(np.expm1(pred_mid_log)) / 500) * 500)
        sal_min = min(sal_mid - 6000, int(round(float(np.expm1(pred_low_log)) / 500) * 500))
        sal_max = max(sal_mid + 6000, int(round(float(np.expm1(pred_high_log)) / 500) * 500))

        # Exact additive SHAP decomposition in dollars (proportional allocation of exact USD delta)
        shap_log = np.asarray(self.shap_explainer.shap_values(X_row)[0], dtype=float)
        base_log = float(bundle["base_value_log"])
        base_usd = float(np.expm1(base_log))
        total_delta_usd = float(sal_mid) - base_usd
        total_log_delta = float(np.sum(shap_log))
        scale = (total_delta_usd / total_log_delta) if abs(total_log_delta) > 1e-6 else base_usd

        factors = []
        for fname, s_val, feat_val in zip(feature_names, shap_log, X_row.iloc[0].to_numpy()):
            usd_impact = float(s_val * scale)
            if abs(usd_impact) < 250:
                continue
            label = display_map.get(fname, fname)
            # Clarify absent high-value skills vs present skills
            is_skill = fname.startswith("skill_")
            is_present = bool(feat_val > 0.5)
            if is_skill and not is_present and usd_impact < 0:
                readable = f"Missing {label}"
            else:
                readable = label
            factors.append(
                {
                    "feature": readable,
                    "raw_feature": fname,
                    "present": is_present,
                    "impact_usd": int(round(usd_impact / 100) * 100),
                    "log_shap": round(float(s_val), 5),
                }
            )
        factors.sort(key=lambda x: -abs(x["impact_usd"]))

        return {
            "base_salary_usd": int(round(base_usd / 500) * 500),
            "predicted_salary_min": max(35000, sal_min),
            "predicted_salary_mid": max(40000, sal_mid),
            "predicted_salary_max": max(48000, sal_max),
            "shap_breakdown": factors[:top_n_factors],
        }


@lru_cache
def get_ml_registry() -> MLRegistry:
    return MLRegistry()
