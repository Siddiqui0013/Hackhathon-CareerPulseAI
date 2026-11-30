-- =============================================================================
-- CareerPulse AI — Supabase PostgreSQL + pgvector Schema
-- You can run this in the Supabase SQL Editor OR let `ml/pipelines/sync_to_supabase.py`
-- initialize it automatically once DATABASE_URL is configured in backend/.env.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Canonical Tech/CS Skill Taxonomy
CREATE TABLE IF NOT EXISTS skills (
    id SERIAL PRIMARY KEY,
    canonical_name TEXT NOT NULL UNIQUE,
    category TEXT NOT NULL,
    tier TEXT NOT NULL DEFAULT 'Intermediate',
    aliases JSONB NOT NULL DEFAULT '[]'::jsonb,
    prerequisites JSONB NOT NULL DEFAULT '[]'::jsonb,
    estimated_hours INTEGER NOT NULL DEFAULT 25,
    embedding VECTOR(384),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Unified Job Market Postings (Seed Historical + Live Free APIs)
CREATE TABLE IF NOT EXISTS jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    external_id TEXT NOT NULL UNIQUE,
    source TEXT NOT NULL,
    title TEXT NOT NULL,
    role_family TEXT NOT NULL DEFAULT 'Software Engineering',
    company TEXT NOT NULL,
    location TEXT NOT NULL DEFAULT 'Remote',
    remote_type TEXT NOT NULL DEFAULT 'Remote',
    seniority TEXT NOT NULL DEFAULT 'Mid',
    salary_min INTEGER,
    salary_max INTEGER,
    salary_mid INTEGER,
    posted_at TIMESTAMPTZ NOT NULL,
    url TEXT,
    description TEXT NOT NULL,
    extracted_skills JSONB NOT NULL DEFAULT '[]'::jsonb,
    cluster_id INTEGER,
    cluster_label TEXT,
    umap_x DOUBLE PRECISION,
    umap_y DOUBLE PRECISION,
    embedding VECTOR(384),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. User Career Intelligence Profiles
CREATE TABLE IF NOT EXISTS profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id TEXT,
    name TEXT NOT NULL DEFAULT 'Candidate',
    current_title TEXT,
    target_role TEXT,
    years_exp DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    location TEXT NOT NULL DEFAULT 'Remote',
    seniority TEXT NOT NULL DEFAULT 'Junior',
    raw_resume_text TEXT,
    parsed_skills JSONB NOT NULL DEFAULT '[]'::jsonb,
    ats_score DOUBLE PRECISION,
    ats_breakdown JSONB NOT NULL DEFAULT '{}'::jsonb,
    predicted_salary_min INTEGER,
    predicted_salary_mid INTEGER,
    predicted_salary_max INTEGER,
    shap_breakdown JSONB NOT NULL DEFAULT '[]'::jsonb,
    umap_x DOUBLE PRECISION,
    umap_y DOUBLE PRECISION,
    embedding VECTOR(384),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Generated Career Roadmaps & Counterfactual ROI Simulations
CREATE TABLE IF NOT EXISTS roadmaps (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    profile_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
    target_role TEXT NOT NULL,
    readiness_score DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    skill_gaps JSONB NOT NULL DEFAULT '[]'::jsonb,
    roi_simulations JSONB NOT NULL DEFAULT '[]'::jsonb,
    graph_nodes JSONB NOT NULL DEFAULT '[]'::jsonb,
    graph_edges JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. AI Career Advisor Persistent Chat & Tool-Call Traces
CREATE TABLE IF NOT EXISTS advisor_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    profile_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
    session_id TEXT NOT NULL,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    tool_calls JSONB NOT NULL DEFAULT '[]'::jsonb,
    provider_used TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. ML Model Evaluations & Academic Benchmarks (Rendered in ML Lab)
CREATE TABLE IF NOT EXISTS ml_evaluations (
    id SERIAL PRIMARY KEY,
    model_name TEXT NOT NULL,
    task_type TEXT NOT NULL,
    version TEXT NOT NULL DEFAULT 'v1',
    metrics JSONB NOT NULL DEFAULT '{}'::jsonb,
    feature_importance JSONB NOT NULL DEFAULT '[]'::jsonb,
    trained_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- HNSW Vector Indexes for Fast Sub-100ms Cosine Similarity Search
CREATE INDEX IF NOT EXISTS idx_jobs_embedding_hnsw
    ON jobs USING hnsw (embedding vector_cosine_ops);

CREATE INDEX IF NOT EXISTS idx_profiles_embedding_hnsw
    ON profiles USING hnsw (embedding vector_cosine_ops);

CREATE INDEX IF NOT EXISTS idx_skills_embedding_hnsw
    ON skills USING hnsw (embedding vector_cosine_ops);

-- Analytical Indexes
CREATE INDEX IF NOT EXISTS idx_jobs_posted_at ON jobs (posted_at DESC);
CREATE INDEX IF NOT EXISTS idx_jobs_role_family ON jobs (role_family);
CREATE INDEX IF NOT EXISTS idx_jobs_seniority ON jobs (seniority);
CREATE INDEX IF NOT EXISTS idx_advisor_session ON advisor_messages (session_id, created_at);
