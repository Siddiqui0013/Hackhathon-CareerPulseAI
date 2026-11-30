from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_profile_demo_and_shap():
    r_demos = client.get("/api/profile/demos")
    assert r_demos.status_code == 200
    assert len(r_demos.json()["demos"]) == 3

    r_load = client.post("/api/profile/load-demo/fullstack-mid")
    assert r_load.status_code == 200
    prof = r_load.json()
    assert prof["name"] == "Bilal Ahmed"
    assert len(prof["parsed_skills"]) >= 10
    assert 50.0 <= prof["ats_score"] <= 100.0
    assert prof["predicted_salary_min"] < prof["predicted_salary_mid"] < prof["predicted_salary_max"]
    assert len(prof["shap_breakdown"]) >= 4
    assert isinstance(prof["umap_x"], float) and isinstance(prof["umap_y"], float)

    # Verify Supabase persistence
    r_get = client.get(f"/api/profile/{prof['id']}")
    assert r_get.status_code == 200
    assert r_get.json()["name"] == "Bilal Ahmed"


def test_profile_upload_txt_resume():
    resume_bytes = (
        b"Ali Raza | Backend Developer (3 years experience)\n"
        b"Experience:\n"
        b"- Built FastAPI services in Python with PostgreSQL and Docker serving 50,000 users and cutting latency by 35%.\n"
        b"Education: B.S. Computer Science.\n"
        b"Skills: Python, FastAPI, PostgreSQL, Docker, AWS, Redis, Git, REST APIs, Pytest.\n"
    )
    resp = client.post(
        "/api/profile/upload-resume",
        files={"file": ("ali_resume.txt", resume_bytes, "text/plain")},
        data={"name": "Ali Raza", "target_role": "Backend Engineering", "location": "Remote (US)"},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "FastAPI" in data["parsed_skills"]
    assert "PostgreSQL" in data["parsed_skills"]
    assert data["predicted_salary_mid"] >= 60000


def test_market_overview_landscape_and_trends():
    r_ov = client.get("/api/market/overview")
    assert r_ov.status_code == 200
    ov = r_ov.json()
    assert ov["kpis"]["total_jobs_analyzed"] >= 4500
    assert len(ov["role_benchmarks"]) >= 10
    assert len(ov["top_paying_skills"]) >= 10

    r_land = client.get("/api/market/landscape")
    assert r_land.status_code == 200
    land = r_land.json()
    assert land["num_clusters"] >= 10
    assert len(land["points"]) >= 500

    r_tr = client.get("/api/market/trends", params={"momentum": "Emerging", "limit": 10})
    assert r_tr.status_code == 200
    tr = r_tr.json()
    assert len(tr["skills"]) >= 5
    assert len(tr["skills"][0]["forecast"]) == 6


def test_hybrid_job_matching_pgvector():
    resp = client.post(
        "/api/jobs/match",
        json={
            "skills": ["Python", "FastAPI", "Large Language Models (LLMs)", "RAG (Retrieval-Augmented Generation)", "Docker", "PostgreSQL"],
            "target_role": "AI / LLM Engineering",
            "seniority": "Mid",
            "limit": 10,
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "pgvector" in data["retrieval_engine"]
    assert len(data["matches"]) == 10
    top = data["matches"][0]
    assert top["match_score"] >= 65.0
    assert "semantic" in top["score_breakdown"]
    assert len(top["matched_skills"]) >= 2


def test_roadmap_and_counterfactual_roi():
    resp = client.post(
        "/api/roadmap/generate",
        json={
            "current_skills": ["Python", "TypeScript", "React", "Next.js", "PostgreSQL", "Docker", "Git"],
            "target_role": "AI / LLM Engineering",
            "seniority": "Mid",
            "location": "Remote (US)",
            "persist": True,
        },
    )
    assert resp.status_code == 200
    rm = resp.json()
    assert rm["target_role"] == "AI / LLM Engineering"
    assert len(rm["skill_gaps_roi"]) >= 4
    assert len(rm["graph_nodes"]) >= 5
    assert len(rm["graph_edges"]) >= 2

    # What-If simulator
    sim = client.post(
        "/api/roadmap/simulate",
        json={
            "current_skills": ["Python", "TypeScript", "React", "PostgreSQL", "Docker"],
            "skills_to_add": ["Large Language Models (LLMs)", "RAG (Retrieval-Augmented Generation)", "Kubernetes"],
            "target_role": "AI / LLM Engineering",
            "seniority": "Mid",
            "location": "Remote (US)",
        },
    )
    assert sim.status_code == 200
    sdata = sim.json()
    assert sdata["delta"]["salary_delta_usd"] > 0
    assert sdata["delta"]["readiness_delta_pct"] > 0


def test_ml_lab_report():
    resp = client.get("/api/ml-lab/report")
    assert resp.status_code == 200
    data = resp.json()
    assert data["report"]["salary_prediction"]["models"]["LightGBM_Primary"]["r2"] >= 0.88
    assert len(data["supabase_evaluations"]) >= 5


def test_advisor_groq_tool_calling():
    resp = client.post(
        "/api/advisor/chat",
        json={
            "message": "If I learn Kubernetes and RAG (Retrieval-Augmented Generation) for AI / LLM Engineering, how much could my salary increase? Use the ROI tool.",
            "mode": "career_pivot",
            "profile_context": {
                "name": "Bilal Ahmed",
                "current_title": "Full-Stack Engineer",
                "target_role": "AI / LLM Engineering",
                "seniority": "Mid",
                "years_exp": 3.5,
                "location": "Remote (US)",
                "skills": ["Python", "TypeScript", "React", "FastAPI", "PostgreSQL", "Docker"],
                "predicted_salary_mid": 125000,
                "ats_score": 88,
            },
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["provider"] in ("groq", "ollama")
    assert len(data["reply"]) > 50
    assert len(data["tool_calls"]) >= 1
