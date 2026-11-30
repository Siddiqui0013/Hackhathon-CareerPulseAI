from fastapi import APIRouter

router = APIRouter(prefix="/api/modules", tags=["Core Modules (Phase 2-3 Scaffold)"])


@router.get("/status")
def module_roadmap_status() -> dict:
    return {
        "modules": [
            {
                "id": "01",
                "slug": "profile",
                "name": "Career Profile Intelligence",
                "ml_techniques": ["Hybrid NLP/Alias Skill Extraction", "LightGBM Salary Regression", "SHAP Explainability"],
                "status": "phase_1_foundation_ready",
            },
            {
                "id": "02",
                "slug": "market",
                "name": "Job Market Intelligence",
                "ml_techniques": ["UMAP + HDBSCAN Role Clustering", "c-TF-IDF Topic Naming", "Holt-Winters Trend Forecasting"],
                "status": "phase_1_foundation_ready",
            },
            {
                "id": "03",
                "slug": "matches",
                "name": "Intelligent Job Matching",
                "ml_techniques": ["pgvector HNSW Dense Retrieval", "BM25 + RRF Hybrid Search", "ONNX Cross-Encoder Reranking"],
                "status": "phase_1_foundation_ready",
            },
            {
                "id": "04",
                "slug": "roadmap",
                "name": "Skill Gap & Career Roadmap",
                "ml_techniques": ["NetworkX PMI Skill Graph", "PageRank Centrality", "Counterfactual Skill ROI Simulation"],
                "status": "phase_1_foundation_ready",
            },
            {
                "id": "05",
                "slug": "advisor",
                "name": "AI Career Advisor",
                "ml_techniques": ["RAG over Profile & Jobs", "Tool-Calling Agent", "Groq -> Local Ollama Fallback"],
                "status": "phase_1_foundation_ready",
            },
            {
                "id": "06",
                "slug": "ml-lab",
                "name": "ML Lab & Model Evaluation",
                "ml_techniques": ["Model Comparison (Ridge vs RF vs LightGBM)", "Silhouette & NDCG@K Benchmarks"],
                "status": "phase_1_foundation_ready",
            },
        ]
    }
