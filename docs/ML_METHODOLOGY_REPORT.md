# CareerPulse AI — Technical Architecture & ML Methodology Report

> **Central Promise:** *Understand your market value. Discover your opportunities. Build a roadmap to your next career move.*
> **Stack Cost:** \$0 (100% Free & Open Source) · **Domain:** Tech, Computer Science & Data Roles.

---

## 1. System Overview

CareerPulse AI integrates **7 distinct AI/ML & NLP techniques** inside a full-stack **Next.js (TypeScript)** + **FastAPI (Python)** + **Supabase (`PostgreSQL + pgvector`)** platform, running completely on CPU via ONNX Runtime (`fastembed`) with a resilient **Groq Cloud → Local Ollama** LLM fallback router.

---

## 2. Dataset & Canonical Skill Ontology

* **Skill Ontology (`ml/data/taxonomy/tech_skills.json`):** 175 canonical Tech/CS/Data skills across 14 domains with curated synonym aliases (e.g., `k8s → Kubernetes`, `ts → TypeScript`), difficulty tiers, prerequisite edges, and estimated learning hours aligned with ESCO/O*NET tech occupations.
* **Unified Job Corpus (`4,542` postings):** Combines live postings fetched from free public APIs (**Remotive**, **Arbeitnow**) with a 24-month calibrated historical Tech/CS dataset spanning 13 role families (`4,495` salary-tagged postings, avg `10.68` extracted canonical skills/posting).

---

## 3. Quantitative ML Benchmarks (Reproducible via `ml/pipelines/run_all_ml.py`)

### 3.1 Supervised Market Value Regression + Explainable AI (SHAP)
Trained on `log(salary_mid)` across `4,495` postings with 5-fold cross-validation + 80/20 holdout split:

| Model | Holdout $R^2$ | 5-Fold CV $R^2$ | Holdout MAE (USD) | MAPE |
| :--- | :---: | :---: | :---: | :---: |
| Ridge Regression (Linear Baseline) | `0.8981` | — | `$11,878` | `7.55%` |
| Random Forest Regressor | `0.9082` | — | `$11,588` | `7.48%` |
| **LightGBM Regressor (Primary)** | **`0.9083`** | **CV Verified** | **`$11,433`** | **`7.36%`** |

* **Prediction Intervals:** Companion LightGBM Quantile Regressors ($\alpha = 0.15, 0.85$) estimate realistic salary bands.
* **Explainable AI (`shap.TreeExplainer`):** Decomposes every user's predicted salary into exact additive USD contributions per skill, seniority level, location tier, and role family.

### 3.2 Hybrid Information Retrieval (`pgvector` HNSW + BM25 RRF)
Evaluated across 24 queries covering all 12 core role families using `BAAI/bge-small-en-v1.5` (384-dim ONNX) stored in Supabase `pgvector`:

| Retrieval Method | Precision@10 | MRR | NDCG@10 |
| :--- | :---: | :---: | :---: |
| BM25 Lexical | `0.9731` | `0.9808` | `0.9921` |
| Dense Semantic (`bge-small-en-v1.5`) | `0.9346` | **`1.0000`** | `0.9905` |
| Hybrid RRF (Dense + BM25) | `0.9538` | `0.9519` | `0.9692` |

Live matching combines Stage-1 **Supabase `pgvector` HNSW + BM25 RRF** with Stage-2 **4-factor explainable scoring** (40% Semantic, 35% IDF-weighted Skill Overlap, 15% Seniority Fit, 10% Preference Fit).

### 3.3 Unsupervised Role Discovery (`UMAP` + `HDBSCAN` + `c-TF-IDF`)
384-dim job embeddings projected to 2D via UMAP (cosine metric) and evaluated against a K-Means silhouette sweep:

| Algorithm | Clusters | Silhouette Score ↑ | Davies-Bouldin ↓ |
| :--- | :---: | :---: | :---: |
| **HDBSCAN (Selected)** | **15** (3.37% noise) | **`0.7462`** | **`0.3409`** |
| K-Means ($k = 14$) | 14 | `0.7178` | `0.4028` |
| K-Means ($k = 12$) | 12 | `0.7131` | `0.4121` |
| K-Means ($k = 8$) | 8 | `0.6606` | `0.4413` |

Clusters are automatically named via **class-based TF-IDF (c-TF-IDF)**, and candidate profiles are projected onto the same 2D manifold (*"You Are Here"*).

### 3.4 Time-Series Skill Demand Forecasting (`statsmodels` Holt Damped Trend)
Evaluated across `114` tracked skills on an 18-month train → 6-month temporal holdout split:
* **Holt Damped Linear Trend MAE:** `2.014` percentage points vs. **Naive Baseline:** `2.297` pp (**+12.3% error reduction**).
* **Momentum Taxonomy:** `17` Emerging · `22` Rising · `30` Stable · `45` Cooling, with 6-month forward forecasts and 95% confidence bands.

### 3.5 Graph Analytics (`NetworkX` PMI + PageRank) & Counterfactual Skill ROI
* **Topology:** `114` skill nodes, `1,214` PMI co-occurrence edges, `6` communities (**Modularity = `0.5997`**), plus directed prerequisite edges from the skill ontology.
* **Counterfactual Simulation:** Re-runs the trained LightGBM salary model and job corpus coverage check for `profile + {skill_subset}` to quantify exact `+$` salary lift and `+%` jobs unlocked before rendering a sequenced **React Flow** dependency roadmap.

### 3.6 Grounded RAG + Tool-Calling AI Career Advisor
* **LLM Router:** OpenAI-compatible router calling **Groq (`openai/gpt-oss-120b` → `openai/gpt-oss-20b` → `qwen/qwen3.8-27b`)** with automatic offline fallback to local **Ollama (`qwen2.5:3b`)**.
* **Live ML Tools:** `predict_salary_and_shap`, `search_matching_jobs`, `simulate_skill_roi`, and `get_skill_market_trends`, persisted with full tool-call traces in Supabase `advisor_messages`.
