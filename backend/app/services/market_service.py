"""
Module 02: Job Market Intelligence Service
- Executive KPIs, role-family salary benchmarks, top paying & in-demand skills.
- 2D UMAP + HDBSCAN Career Landscape clusters and scatter data.
- 24-month historical + 6-month Holt-Winters skill demand forecasts.
"""
from __future__ import annotations

from collections import Counter
from typing import Any

import numpy as np
import pandas as pd

from app.services.ml_registry import get_ml_registry


def get_market_overview() -> dict[str, Any]:
    reg = get_ml_registry()
    df = reg.jobs_df
    forecasts = reg.skill_forecasts
    clusters = reg.market_clusters

    sal_df = df[df["salary_mid"].notna()]
    median_sal = int(round(float(sal_df["salary_mid"].median()), -2)) if len(sal_df) else 0
    p75_sal = int(round(float(sal_df["salary_mid"].quantile(0.75)), -2)) if len(sal_df) else 0

    # Salary & volume by role family
    role_stats = []
    for rf, grp in df.groupby("role_family"):
        s = grp["salary_mid"].dropna()
        if len(grp) < 10:
            continue
        role_stats.append(
            {
                "role_family": str(rf),
                "job_count": int(len(grp)),
                "median_salary_usd": int(round(float(s.median()), -2)) if len(s) else None,
                "p25_salary_usd": int(round(float(s.quantile(0.25)), -2)) if len(s) else None,
                "p75_salary_usd": int(round(float(s.quantile(0.75)), -2)) if len(s) else None,
                "remote_pct": round(float((grp["remote_type"] == "Remote").mean() * 100.0), 1),
            }
        )
    role_stats.sort(key=lambda x: -(x["median_salary_usd"] or 0))

    # Salary by seniority
    seniority_order = ["Junior", "Mid", "Senior", "Staff/Principal"]
    seniority_stats = []
    for sen in seniority_order:
        grp = sal_df[sal_df["seniority"] == sen]
        if len(grp) == 0:
            continue
        seniority_stats.append(
            {
                "seniority": sen,
                "job_count": int(len(grp)),
                "median_salary_usd": int(round(float(grp["salary_mid"].median()), -2)),
                "p25_salary_usd": int(round(float(grp["salary_mid"].quantile(0.25)), -2)),
                "p75_salary_usd": int(round(float(grp["salary_mid"].quantile(0.75)), -2)),
            }
        )

    # Top skills by demand & median salary
    skill_counts = Counter(s for sks in df["extracted_skills"] for s in sks)
    skill_sals: dict[str, list[int]] = {}
    for sks, sal in zip(sal_df["extracted_skills"], sal_df["salary_mid"]):
        val = int(sal)
        for s in sks:
            skill_sals.setdefault(s, []).append(val)

    top_demand_skills = [
        {
            "skill": sk,
            "job_count": int(cnt),
            "demand_pct": round((cnt / len(df)) * 100.0, 1),
            "median_salary_usd": int(round(float(np.median(skill_sals[sk])), -2))
            if sk in skill_sals
            else None,
        }
        for sk, cnt in skill_counts.most_common(15)
    ]

    top_paying_skills = sorted(
        [
            {
                "skill": sk,
                "job_count": int(len(sals)),
                "median_salary_usd": int(round(float(np.median(sals)), -2)),
            }
            for sk, sals in skill_sals.items()
            if len(sals) >= 40
        ],
        key=lambda x: -x["median_salary_usd"],
    )[:15]

    live_count = int((df["source"] != "historical_tech_seed").sum())
    emerging_list = [s for s in forecasts.get("skills", []) if s["momentum"] == "Emerging"]

    return {
        "kpis": {
            "total_jobs_analyzed": int(len(df)),
            "live_api_jobs": live_count,
            "median_tech_salary_usd": median_sal,
            "p75_tech_salary_usd": p75_sal,
            "remote_share_pct": round(float((df["remote_type"] == "Remote").mean() * 100.0), 1),
            "discovered_clusters": int(clusters.get("num_clusters", 0)),
            "fastest_growing_skill": emerging_list[0]["skill"] if emerging_list else "AI Agents & Tool Calling",
            "fastest_growing_yoy_pct": emerging_list[0]["yoy_growth_pct"] if emerging_list else 0.0,
        },
        "role_benchmarks": role_stats,
        "seniority_benchmarks": seniority_stats,
        "top_demand_skills": top_demand_skills,
        "top_paying_skills": top_paying_skills,
        "sources": {str(k): int(v) for k, v in df["source"].value_counts().to_dict().items()},
    }


def get_career_landscape(role_family: str | None = None, seniority: str | None = None) -> dict[str, Any]:
    reg = get_ml_registry()
    data = reg.market_clusters
    points = data.get("scatter_sample", [])
    if role_family:
        points = [p for p in points if p["role_family"].lower() == role_family.lower()]
    if seniority:
        points = [p for p in points if p["seniority"].lower() == seniority.lower()]
    return {
        "selected_algorithm": data.get("selected_algorithm"),
        "num_clusters": data.get("num_clusters"),
        "metrics": data.get("metrics", {}),
        "clusters": data.get("clusters", []),
        "points": points,
    }


def get_skill_trends(
    momentum: str | None = None,
    search: str | None = None,
    limit: int = 30,
) -> dict[str, Any]:
    reg = get_ml_registry()
    fc = reg.skill_forecasts
    skills = fc.get("skills", [])
    if momentum and momentum.lower() != "all":
        skills = [s for s in skills if s["momentum"].lower() == momentum.lower()]
    if search:
        q = search.lower()
        skills = [s for s in skills if q in s["skill"].lower()]
    return {
        "months_analyzed": fc.get("months_analyzed"),
        "horizon_months": fc.get("horizon_months", 6),
        "momentum_distribution": fc.get("momentum_distribution", {}),
        "evaluation": fc.get("evaluation", {}),
        "total_matched": len(skills),
        "skills": skills[:limit],
    }
