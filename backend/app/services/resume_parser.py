"""
Module 01: Career Profile Intelligence Service
- Parses PDF / DOCX / plain-text resumes.
- Extracts canonical Tech/CS skills via alias matcher + FastEmbed semantic skill recovery.
- Computes transparent ATS Readiness Score (0-100) with actionable feedback.
- Computes LightGBM salary range + SHAP waterfall + 2D UMAP coordinates.
- Persists profiles to Supabase and provides 3 instant demo personas.
"""
from __future__ import annotations

import io
import json
import re
from typing import Any
import uuid

from docx import Document
import numpy as np
import pdfplumber
from sqlalchemy import text

from app.core.database import get_engine
from app.services.ml_registry import get_ml_registry
from app.services.taxonomy import get_taxonomy_service

ACTION_VERBS = {
    "architected", "automated", "built", "created", "delivered", "deployed", "designed",
    "developed", "engineered", "improved", "implemented", "launched", "led", "migrated",
    "optimized", "orchestrated", "reduced", "refactored", "scaled", "shipped", "trained",
}

DEMO_PERSONAS: dict[str, dict[str, Any]] = {
    "cs-grad": {
        "slug": "cs-grad",
        "label": "CS Fresh Grad",
        "name": "Amina Tariq",
        "current_title": "Computer Science Graduate & Intern",
        "target_role": "Full-Stack Engineering",
        "years_exp": 0.5,
        "seniority": "Junior",
        "location": "Remote (Global)",
        "remote_type": "Remote",
        "resume_text": (
            "Amina Tariq | Computer Science Graduate\n"
            "Summary: Final-year CS student with strong fundamentals in algorithms, web apps, and SQL databases.\n"
            "Education: B.S. Computer Science (GPA 3.7/4.0), Data Structures & Algorithms, Operating Systems.\n"
            "Experience:\n"
            "- Software Engineering Intern at NovaLabs (2025): Built 3 REST APIs using Python and Flask backed by PostgreSQL, reducing query latency by 28%.\n"
            "- Developed responsive React and Tailwind CSS dashboards consuming JSON endpoints for 400+ active students.\n"
            "Projects:\n"
            "- Real-time Study Tracker built with JavaScript, React, Node.js, Express.js, MongoDB, and Git.\n"
            "- Implemented unit tests with Pytest and Jest.\n"
            "Skills: Python, JavaScript, React, HTML5, CSS3, Tailwind CSS, Node.js, Express.js, Flask, SQL, PostgreSQL, MongoDB, Git, REST APIs, Data Structures & Algorithms, Pytest."
        ),
    },
    "fullstack-mid": {
        "slug": "fullstack-mid",
        "label": "Mid Full-Stack → AI Engineer",
        "name": "Bilal Ahmed",
        "current_title": "Full-Stack Software Engineer",
        "target_role": "AI / LLM Engineering",
        "years_exp": 3.5,
        "seniority": "Mid",
        "location": "Remote (US)",
        "remote_type": "Remote",
        "resume_text": (
            "Bilal Ahmed | Full-Stack Engineer (3.5 Years Experience)\n"
            "Summary: Full-stack TypeScript & Python engineer scaling SaaS platforms, transitioning into applied AI & LLM engineering.\n"
            "Experience:\n"
            "- Full-Stack Engineer at CloudCraft (2023-2026): Architected Next.js + TypeScript frontend and FastAPI microservices serving 85,000 monthly active users with 99.95% uptime.\n"
            "- Optimized PostgreSQL indexing and Redis caching, cutting API p95 latency from 420ms to 95ms.\n"
            "- Containerized services with Docker and automated GitHub Actions CI/CD deployments on AWS.\n"
            "- Built internal documentation Q&A prototype using OpenAI API, Prompt Engineering, and pgvector.\n"
            "Education: B.S. Software Engineering.\n"
            "Skills: TypeScript, JavaScript, React, Next.js, Tailwind CSS, Python, FastAPI, Node.js, PostgreSQL, Redis, Docker, AWS, CI/CD, Git, REST APIs, GraphQL, Authentication & OAuth2, Prompt Engineering, Vector Databases, System Design."
        ),
    },
    "analyst-to-ml": {
        "slug": "analyst-to-ml",
        "label": "Data Analyst → ML Engineer",
        "name": "Sara Khan",
        "current_title": "Senior Data Analyst",
        "target_role": "Machine Learning Engineering",
        "years_exp": 4.0,
        "seniority": "Mid",
        "location": "New York, NY",
        "remote_type": "Hybrid",
        "resume_text": (
            "Sara Khan | Data Analyst & Aspiring Machine Learning Engineer (4 Years Experience)\n"
            "Summary: Quantitative analyst experienced in SQL analytics, Python modeling, experimentation, and BI dashboards seeking transition to production Machine Learning Engineering.\n"
            "Experience:\n"
            "- Senior Data Analyst at FinPulse (2023-2026): Engineered automated SQL & dbt data models in Snowflake powering executive Tableau dashboards across $40M ARR.\n"
            "- Built churn propensity models using Python, Pandas, Scikit-learn, and XGBoost, lifting retention campaigns by 14%.\n"
            "- Designed 25+ A/B testing experiments using statistical hypothesis testing.\n"
            "- Data Analyst at RetailIQ (2022-2023): Automated ETL reporting scripts in Python and Excel, saving 12 hours/week.\n"
            "Education: M.S. Data Analytics.\n"
            "Skills: Python, SQL, Pandas, NumPy, Scikit-learn, XGBoost / LightGBM, Statistics & Probability, A/B Testing & Experimentation, Tableau, Snowflake, dbt, PostgreSQL, Data Visualization, Feature Engineering, Machine Learning, Git."
        ),
    },
}


def extract_text_from_upload(filename: str, content_bytes: bytes) -> str:
    low = filename.lower()
    if low.endswith(".pdf"):
        parts = []
        with pdfplumber.open(io.BytesIO(content_bytes)) as pdf:
            for page in pdf.pages[:10]:
                txt = page.extract_text() or ""
                if txt.strip():
                    parts.append(txt)
        return "\n".join(parts).strip()
    if low.endswith(".docx"):
        doc = Document(io.BytesIO(content_bytes))
        return "\n".join(p.text for p in doc.paragraphs if p.text.strip()).strip()
    return content_bytes.decode("utf-8", errors="ignore").strip()


def infer_years_and_seniority(text_raw: str, explicit_years: float | None = None) -> tuple[float, str]:
    years = explicit_years
    if years is None:
        m = re.search(r"(\d+(?:\.\d+)?)\+?\s*(?:years?|yrs?)\s+(?:of\s+)?experience", text_raw, re.I)
        if m:
            years = min(25.0, float(m.group(1)))
        else:
            # Estimate from year spans like 2021-2026
            found_years = [int(y) for y in re.findall(r"\b(20[0-2]\d)\b", text_raw)]
            if len(found_years) >= 2:
                span = max(found_years) - min(found_years)
                years = float(min(18, max(0, span)))
            else:
                years = 1.5

    low = text_raw.lower()
    if years >= 8.0 or any(k in low for k in ("staff engineer", "principal engineer", "distinguished")):
        seniority = "Staff/Principal"
    elif years >= 4.5 or "senior " in low or "lead " in low:
        seniority = "Senior"
    elif years < 1.8 or any(k in low for k in ("fresh grad", "intern", "student", "b.s.", "junior")):
        seniority = "Junior"
    else:
        seniority = "Mid"
    return round(float(years), 1), seniority


def infer_best_role_family(skills: list[str], text_raw: str) -> str:
    reg = get_ml_registry()
    skill_set = set(skills)
    best_role = "Software Engineering"
    best_score = -1.0
    low = text_raw.lower()

    for rf, prof in reg.role_profiles.items():
        req_skills = {s["skill"]: s["prevalence_pct"] / 100.0 for s in prof.get("skills", [])}
        overlap = sum(w for sk, w in req_skills.items() if sk in skill_set)
        # Small title boost if role family keywords appear explicitly
        if rf.lower().split()[0] in low:
            overlap += 0.45
        if overlap > best_score:
            best_score = overlap
            best_role = rf
    return best_role


def compute_ats_score(text_raw: str, extracted_skills: list[str]) -> tuple[float, dict[str, Any]]:
    low = text_raw.lower()
    words = re.findall(r"\b\w+\b", text_raw)
    word_count = len(words)

    # 1. Section Completeness (25 pts)
    sections = {
        "experience": any(k in low for k in ("experience", "employment", "work history")),
        "skills": any(k in low for k in ("skills", "technologies", "tech stack")),
        "education": any(k in low for k in ("education", "university", "b.s.", "m.s.", "bachelor", "degree")),
        "projects_or_summary": any(k in low for k in ("projects", "summary", "profile", "about")),
    }
    section_pts = round((sum(sections.values()) / 4.0) * 25.0, 1)

    # 2. Quantified Impact Metrics (20 pts)
    metrics_found = re.findall(r"(\d+%|\$\d+[kKmMbB]?|\d+\+?\s*(?:users|ms|seconds|hours|x|million|k\b))", text_raw, re.I)
    impact_pts = round(min(20.0, len(metrics_found) * 4.5), 1)

    # 3. Technical Skill Breadth (25 pts)
    skill_pts = round(min(25.0, (len(extracted_skills) / 14.0) * 25.0), 1)

    # 4. Action Verbs & Impact Phrasing (15 pts)
    verb_hits = len({w.lower() for w in words} & ACTION_VERBS)
    verb_pts = round(min(15.0, (verb_hits / 6.0) * 15.0), 1)

    # 5. Length & Format Hygiene (15 pts)
    if 180 <= word_count <= 900:
        length_pts = 15.0
    elif 100 <= word_count < 180 or 900 < word_count <= 1300:
        length_pts = 10.5
    else:
        length_pts = 6.0

    total = round(min(100.0, section_pts + impact_pts + skill_pts + verb_pts + length_pts), 1)

    tips: list[str] = []
    if not sections["experience"]:
        tips.append("Add a clearly labeled 'Experience' section with role titles and dates.")
    if not sections["education"]:
        tips.append("Include an 'Education' section with degree and graduation year.")
    if len(metrics_found) < 3:
        tips.append("Quantify at least 3 achievements with concrete numbers (%, latency ms, users, revenue).")
    if len(extracted_skills) < 10:
        tips.append("Expand your Technical Skills section with specific frameworks, cloud, and database tools.")
    if verb_hits < 4:
        tips.append("Start bullet points with strong engineering action verbs (Architected, Built, Optimized, Scaled).")
    if word_count < 180:
        tips.append("Resume is quite short — add project impact bullets describing architecture and outcomes.")
    if not tips:
        tips.append("Strong ATS structure! Tailor top 3 skills to each target job description for maximum match.")

    return total, {
        "total_score": total,
        "word_count": word_count,
        "quantified_metrics_count": len(metrics_found),
        "action_verbs_count": verb_hits,
        "subscores": {
            "section_completeness": {"score": section_pts, "max": 25},
            "quantified_impact": {"score": impact_pts, "max": 20},
            "technical_skill_breadth": {"score": skill_pts, "max": 25},
            "action_verbs": {"score": verb_pts, "max": 15},
            "length_and_structure": {"score": length_pts, "max": 15},
        },
        "sections_detected": sections,
        "improvement_tips": tips,
    }


def extract_hybrid_skills(text_raw: str) -> list[str]:
    """Combines fast canonical alias matching with FastEmbed semantic skill recovery."""
    taxonomy = get_taxonomy_service()
    exact_skills = set(taxonomy.extract_skills(text_raw))

    # Semantic recovery: check short skill/bullet phrases against skill embeddings
    if len(text_raw) > 40:
        try:
            reg = get_ml_registry()
            skill_names, skill_embs = reg.skill_embeddings
            chunks = [c.strip() for c in re.split(r"[\n•\-;|]+", text_raw) if 12 <= len(c.strip()) <= 160][:12]
            if chunks:
                c_embs = np.array(list(reg.embedder.embed(chunks)), dtype=np.float32)
                c_embs = c_embs / np.clip(np.linalg.norm(c_embs, axis=1, keepdims=True), 1e-8, None)
                sim_matrix = c_embs @ skill_embs.T
                max_sims = sim_matrix.max(axis=0)
                for idx in np.where(max_sims >= 0.78)[0]:
                    exact_skills.add(skill_names[int(idx)])
        except Exception:
            pass
    return sorted(exact_skills)


def analyze_and_save_profile(
    *,
    name: str = "Candidate",
    resume_text: str = "",
    manual_skills: list[str] | None = None,
    current_title: str | None = None,
    target_role: str | None = None,
    years_exp: float | None = None,
    seniority: str | None = None,
    location: str = "Remote (US)",
    remote_type: str = "Remote",
    persist: bool = True,
) -> dict[str, Any]:
    reg = get_ml_registry()
    taxonomy = get_taxonomy_service()

    extracted = extract_hybrid_skills(resume_text) if resume_text else []
    combined_skills = sorted(set(extracted) | set(manual_skills or []))

    inferred_years, inferred_seniority = infer_years_and_seniority(resume_text, years_exp)
    final_seniority = seniority if seniority in ("Junior", "Mid", "Senior", "Staff/Principal") else inferred_seniority
    inferred_role = infer_best_role_family(combined_skills, resume_text)
    final_target = target_role or inferred_role

    ats_score, ats_breakdown = compute_ats_score(
        resume_text or f"Skills: {', '.join(combined_skills)}", combined_skills
    )

    salary_result = reg.predict_salary_with_shap(
        skills=combined_skills,
        role_family=inferred_role,
        seniority=final_seniority,
        location=location,
        remote_type=remote_type,
    )

    embed_input = (
        f"{current_title or inferred_role} | {final_seniority} | Target: {final_target} | "
        f"Skills: {', '.join(combined_skills)}. {resume_text[:500]}"
    )
    vec = reg.embed_text(embed_input)
    umap_x, umap_y = reg.project_umap(vec)

    # Categorize skills for UI grouping
    skill_details = []
    for sk in combined_skills:
        meta = taxonomy.by_canonical.get(sk, {})
        skill_details.append(
            {
                "name": sk,
                "category": meta.get("category", "Other"),
                "tier": meta.get("tier", "Intermediate"),
            }
        )

    profile_id = str(uuid.uuid4())
    if persist:
        engine = get_engine()
        if engine is not None:
            vec_str = "[" + ",".join(f"{x:.5f}" for x in vec.tolist()) + "]"
            with engine.begin() as conn:
                conn.execute(
                    text(
                        """
                        INSERT INTO profiles (
                            id, name, current_title, target_role, years_exp, location, seniority,
                            raw_resume_text, parsed_skills, ats_score, ats_breakdown,
                            predicted_salary_min, predicted_salary_mid, predicted_salary_max,
                            shap_breakdown, umap_x, umap_y, embedding
                        ) VALUES (
                            CAST(:id AS uuid), :name, :current_title, :target_role, :years_exp, :location, :seniority,
                            :raw_resume_text, CAST(:parsed_skills AS jsonb), :ats_score, CAST(:ats_breakdown AS jsonb),
                            :sal_min, :sal_mid, :sal_max,
                            CAST(:shap_breakdown AS jsonb), :umap_x, :umap_y, CAST(:embedding AS vector)
                        )
                        """
                    ),
                    {
                        "id": profile_id,
                        "name": name,
                        "current_title": current_title or inferred_role,
                        "target_role": final_target,
                        "years_exp": inferred_years,
                        "location": location,
                        "seniority": final_seniority,
                        "raw_resume_text": resume_text[:12000],
                        "parsed_skills": json.dumps(combined_skills),
                        "ats_score": ats_score,
                        "ats_breakdown": json.dumps(ats_breakdown),
                        "sal_min": salary_result["predicted_salary_min"],
                        "sal_mid": salary_result["predicted_salary_mid"],
                        "sal_max": salary_result["predicted_salary_max"],
                        "shap_breakdown": json.dumps(salary_result["shap_breakdown"]),
                        "umap_x": umap_x,
                        "umap_y": umap_y,
                        "embedding": vec_str,
                    },
                )

    return {
        "id": profile_id,
        "name": name,
        "current_title": current_title or inferred_role,
        "inferred_role_family": inferred_role,
        "target_role": final_target,
        "years_exp": inferred_years,
        "seniority": final_seniority,
        "location": location,
        "remote_type": remote_type,
        "parsed_skills": combined_skills,
        "skill_details": skill_details,
        "ats_score": ats_score,
        "ats_breakdown": ats_breakdown,
        "base_salary_usd": salary_result["base_salary_usd"],
        "predicted_salary_min": salary_result["predicted_salary_min"],
        "predicted_salary_mid": salary_result["predicted_salary_mid"],
        "predicted_salary_max": salary_result["predicted_salary_max"],
        "shap_breakdown": salary_result["shap_breakdown"],
        "umap_x": umap_x,
        "umap_y": umap_y,
    }


def get_profile_by_id(profile_id: str) -> dict[str, Any] | None:
    engine = get_engine()
    if engine is None:
        return None
    with engine.connect() as conn:
        row = conn.execute(
            text(
                """
                SELECT id::text, name, current_title, target_role, years_exp, location, seniority,
                       raw_resume_text, parsed_skills, ats_score, ats_breakdown,
                       predicted_salary_min, predicted_salary_mid, predicted_salary_max,
                       shap_breakdown, umap_x, umap_y, created_at
                FROM profiles WHERE id = CAST(:pid AS uuid)
                """
            ),
            {"pid": profile_id},
        ).fetchone()
    if row is None:
        return None
    data = dict(row._mapping)
    if data.get("created_at"):
        data["created_at"] = data["created_at"].isoformat()
    return data


def list_recent_profiles(limit: int = 10) -> list[dict[str, Any]]:
    engine = get_engine()
    if engine is None:
        return []
    with engine.connect() as conn:
        rows = conn.execute(
            text(
                """
                SELECT id::text, name, current_title, target_role, years_exp, location, seniority,
                       parsed_skills, ats_score, predicted_salary_min, predicted_salary_mid,
                       predicted_salary_max, umap_x, umap_y, created_at
                FROM profiles ORDER BY created_at DESC LIMIT :lim
                """
            ),
            {"lim": limit},
        ).fetchall()
    out = []
    for r in rows:
        d = dict(r._mapping)
        if d.get("created_at"):
            d["created_at"] = d["created_at"].isoformat()
        out.append(d)
    return out
