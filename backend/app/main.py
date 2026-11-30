from pathlib import Path
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import get_settings
from app.core.database import check_database_health
from app.core.llm_router import LLMRouter
from app.routers import (
    advisor,
    jobs,
    market,
    ml_lab,
    modules,
    platform,
    profile,
    roadmap,
)
from app.services.taxonomy import get_taxonomy_service

settings = get_settings()

app = FastAPI(
    title=settings.app_name,
    version="0.3.0",
    description="AI-Powered Career Intelligence & Job Market Analytics Platform",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(platform.router)
app.include_router(modules.router)
app.include_router(profile.router)
app.include_router(market.router)
app.include_router(jobs.router)
app.include_router(roadmap.router)
app.include_router(advisor.router)
app.include_router(ml_lab.router)


@app.get("/", tags=["Health"])
def root() -> dict:
    return {
        "name": settings.app_name,
        "promise": "Understand your market value. Discover your opportunities. Build a roadmap to your next career move.",
        "docs": "/docs",
        "health": "/health",
    }


@app.get("/health", tags=["Health"])
def health() -> dict:
    db_status = check_database_health()
    llm_status = LLMRouter().status()
    taxonomy = get_taxonomy_service().summary()
    corpus_ready = (Path(settings.ml_data_dir) / "processed" / "jobs_corpus.parquet").exists()

    return {
        "status": "ok",
        "app": settings.app_name,
        "environment": settings.app_env,
        "database": db_status,
        "llm_router": llm_status,
        "taxonomy": taxonomy,
        "dataset_ready": corpus_ready,
    }
