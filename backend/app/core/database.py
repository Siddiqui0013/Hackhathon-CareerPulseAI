from collections.abc import Generator
from pathlib import Path
from sqlalchemy import create_engine, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import get_settings


class Base(DeclarativeBase):
    pass


_engine: Engine | None = None
_SessionLocal: sessionmaker[Session] | None = None


def get_engine() -> Engine | None:
    global _engine, _SessionLocal
    settings = get_settings()
    if not settings.is_database_configured:
        return None
    if _engine is None:
        db_url = settings.database_url
        if db_url.startswith("postgresql://"):
            db_url = db_url.replace("postgresql://", "postgresql+psycopg://", 1)
        _engine = create_engine(
            db_url,
            pool_pre_ping=True,
            pool_size=5,
            max_overflow=10,
        )
        _SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=_engine)
    return _engine


def get_db() -> Generator[Session | None, None, None]:
    engine = get_engine()
    if engine is None or _SessionLocal is None:
        yield None
        return
    db = _SessionLocal()
    try:
        yield db
    finally:
        db.close()


def check_database_health() -> dict:
    settings = get_settings()
    if not settings.is_database_configured:
        return {
            "configured": False,
            "connected": False,
            "pgvector_enabled": False,
            "message": "Placeholder DATABASE_URL detected. Paste your Supabase connection string in backend/.env.",
        }
    try:
        engine = get_engine()
        assert engine is not None
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
            ext = conn.execute(
                text("SELECT 1 FROM pg_extension WHERE extname = 'vector'")
            ).fetchone()
        return {
            "configured": True,
            "connected": True,
            "pgvector_enabled": ext is not None,
            "message": "Connected to Supabase PostgreSQL.",
        }
    except Exception as exc:
        return {
            "configured": True,
            "connected": False,
            "pgvector_enabled": False,
            "message": f"Connection failed: {exc}",
        }


def init_supabase_schema() -> None:
    """Applies backend/supabase_schema.sql directly against Supabase PostgreSQL."""
    engine = get_engine()
    if engine is None:
        raise RuntimeError("DATABASE_URL is not configured in backend/.env.")
    schema_path = Path(__file__).resolve().parents[2] / "supabase_schema.sql"
    sql = schema_path.read_text(encoding="utf-8")
    with engine.begin() as conn:
        conn.execute(text(sql))
