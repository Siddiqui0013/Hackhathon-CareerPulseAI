# CareerPulse AI — Career Intelligence & Job Market Analytics Platform

> **Understand your market value. Discover your opportunities. Build a roadmap to your next career move.**

An end-to-end, **100% free** AI/ML semester project combining **Next.js (TypeScript)**, **FastAPI (Python)**, **Supabase (`PostgreSQL + pgvector`)**, **7 distinct AI/ML pipelines**, and a **Groq → local Ollama** LLM router.

---

## Core Modules & AI/ML Techniques

| # | Module | AI / ML Techniques |
| :- | :--- | :--- |
| **01** | **Career Profile Intelligence** | Hybrid NLP/Alias Skill Extraction (`pdfplumber` + canonical Tech/CS ontology), `LightGBM` Salary Regression (vs. Ridge & Random Forest baselines), and **SHAP** explainability. |
| **02** | **Job Market Intelligence** | `UMAP` + `HDBSCAN` role clustering, `c-TF-IDF` cluster naming, and `statsmodels` Holt-Winters skill demand forecasting. |
| **03** | **Intelligent Job Matching** | `pgvector` HNSW dense retrieval (`BAAI/bge-small-en-v1.5` via ONNX `fastembed`) + `BM25` + Reciprocal Rank Fusion + ONNX Cross-Encoder reranking. |
| **04** | **Skill Gap & Career Roadmap** | `NetworkX` PMI skill co-occurrence graph, PageRank centrality, prerequisite-aware pathfinding, and **Counterfactual Skill ROI Simulation**. |
| **05** | **AI Career Advisor** | Grounded RAG + Tool-Calling Agent backed by **Groq** (`llama-3.3-70b-versatile`) with automatic fallback to local **Ollama** (`qwen2.5:3b`). |
| **06** | **ML Lab** | Quantitative evaluation dashboard (MAE, RMSE, $R^2$, Silhouette Score, NDCG@10, feature importance). |

---

## Quick Start

### 1. Paste Your Free Credentials
Edit `backend/.env` and `frontend/.env.local` (see [docs/SETUP_CREDENTIALS.md](docs/SETUP_CREDENTIALS.md) for exact click-by-click instructions).

### 2. Run Data Ingestion & Sync to Supabase
```powershell
$env:UV_CACHE_DIR = "d:\Hackhathon\.cache\uv"
cd d:\Hackhathon\backend

# Generate canonical Tech/CS skill taxonomy & ingest live + historical jobs
..\.tools\uv\uv.exe run python ..\ml\pipelines\00_build_taxonomy.py
..\.tools\uv\uv.exe run python ..\ml\pipelines\01_ingest_jobs.py

# Push schema (pgvector) + taxonomy + jobs to Supabase
..\.tools\uv\uv.exe run python ..\ml\pipelines\sync_to_supabase.py
```

### 3. Run Backend (FastAPI) & Frontend (Next.js)
```powershell
# Terminal 1 — FastAPI (http://localhost:8000/docs)
cd d:\Hackhathon\backend
..\.tools\uv\uv.exe run uvicorn app.main:app --reload --port 8000

# Terminal 2 — Next.js (http://localhost:3000)
cd d:\Hackhathon\frontend
npm run dev
```
