from functools import lru_cache
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=Path(__file__).resolve().parents[2] / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "CareerPulse AI"
    app_env: str = "development"
    api_cors_origins: str = "http://localhost:3000"

    # Supabase / PostgreSQL + pgvector
    database_url: str = ""
    supabase_url: str = ""
    supabase_publishable_key: str = ""
    supabase_secret_key: str = ""
    supabase_jwks_url: str = ""
    supabase_anon_key: str = ""
    supabase_service_role_key: str = ""

    # Groq Free API (Primary LLM)
    groq_api_key: str = ""
    groq_model: str = "openai/gpt-oss-120b"

    # Local Ollama Fallback
    ollama_base_url: str = "http://localhost:11434/v1"
    ollama_model: str = "qwen2.5:3b"
    enable_ollama_fallback: bool = True

    # Optional Free Adzuna API
    adzuna_app_id: str = ""
    adzuna_app_key: str = ""

    # Local Storage-Safe Paths on D:
    fastembed_cache_path: str = "d:/Hackhathon/.cache/fastembed"
    ml_artifacts_dir: str = "d:/Hackhathon/ml/artifacts"
    ml_data_dir: str = "d:/Hackhathon/ml/data"

    @property
    def cors_origins_list(self) -> list[str]:
        return [o.strip() for o in self.api_cors_origins.split(",") if o.strip()]

    @property
    def is_database_configured(self) -> bool:
        if not self.database_url:
            return False
        placeholders = ("YOUR_SUPABASE_DB_PASSWORD", "YOUR_PROJECT_REF")
        return not any(p in self.database_url for p in placeholders)

    @property
    def is_groq_configured(self) -> bool:
        if not self.groq_api_key:
            return False
        return "YOUR_GROQ_API_KEY" not in self.groq_api_key


@lru_cache
def get_settings() -> Settings:
    return Settings()
