"""
Module 04: Skill Gap Analysis, Counterfactual Skill ROI Simulator & NetworkX Dependency Roadmap
- Computes role readiness score against target role_profiles.
- Counterfactual Simulation: simulates adding each missing skill through LightGBM Salary Model
  and the 4,542-job corpus to quantify exact +$ salary lift and +% additional jobs unlocked.
- Builds a prerequisite-sequenced React Flow DAG (nodes & edges) from current skills to target role.
"""
from __future__ import annotations

import json
from typing import Any
import uuid

import networkx as nx
from sqlalchemy import text

from app.core.database import get_engine
from app.services.ml_registry import get_ml_registry
from app.services.taxonomy import get_taxonomy_service


def _count_qualified_jobs(
    df_role_skills: list[set[str]], candidate_skills: set[str], threshold: float = 0.50
) -> int:
    """Counts jobs where candidate covers >= threshold (50%) of required canonical skills."""
    cnt = 0
    for j_skills in df_role_skills:
        if not j_skills:
            continue
        if len(j_skills & candidate_skills) / len(j_skills) >= threshold:
            cnt += 1
    return cnt


def simulate_skills_counterfactual(
    *,
    current_skills: list[str],
    skills_to_add: list[str],
    target_role: str,
    seniority: str = "Mid",
    location: str = "Remote (US)",
    remote_type: str = "Remote",
) -> dict[str, Any]:
    """What-If ML Simulator: predicts exact new salary, SHAP drivers, readiness & unlocked jobs."""
    reg = get_ml_registry()
    role_prof = reg.role_profiles.get(target_role) or next(iter(reg.role_profiles.values()))
    role_name = role_prof["role_family"]

    base_set = set(current_skills)
    new_set = base_set | set(skills_to_add)

    base_sal = reg.predict_salary_with_shap(
        skills=sorted(base_set),
        role_family=role_name,
        seniority=seniority,
        location=location,
        remote_type=remote_type,
        top_n_factors=8,
    )
    new_sal = reg.predict_salary_with_shap(
        skills=sorted(new_set),
        role_family=role_name,
        seniority=seniority,
        location=location,
        remote_type=remote_type,
        top_n_factors=8,
    )

    df = reg.jobs_df
    role_df = df[df["role_family"] == role_name]
    role_skill_sets = [set(sks) for sks in role_df["extracted_skills"]]
    total_role_jobs = max(len(role_skill_sets), 1)

    base_qualified = _count_qualified_jobs(role_skill_sets, base_set, threshold=0.50)
    new_qualified = _count_qualified_jobs(role_skill_sets, new_set, threshold=0.50)

    # Role readiness weighted by skill prevalence
    req_skills = role_prof.get("skills", [])
    total_w = sum(s["prevalence_pct"] for s in req_skills) or 1.0
    base_ready = round(
        sum(s["prevalence_pct"] for s in req_skills if s["skill"] in base_set) / total_w * 100.0, 1
    )
    new_ready = round(
        sum(s["prevalence_pct"] for s in req_skills if s["skill"] in new_set) / total_w * 100.0, 1
    )

    taxonomy = get_taxonomy_service()
    added_hours = sum(
        int(taxonomy.by_canonical.get(s, {}).get("estimated_hours", 25))
        for s in skills_to_add
        if s not in base_set
    )

    return {
        "target_role": role_name,
        "added_skills": [s for s in skills_to_add if s not in base_set],
        "estimated_learning_hours": added_hours,
        "baseline": {
            "salary_mid": base_sal["predicted_salary_mid"],
            "salary_min": base_sal["predicted_salary_min"],
            "salary_max": base_sal["predicted_salary_max"],
            "readiness_pct": base_ready,
            "qualified_jobs": base_qualified,
            "qualified_jobs_pct": round(base_qualified / total_role_jobs * 100.0, 1),
        },
        "simulated": {
            "salary_mid": new_sal["predicted_salary_mid"],
            "salary_min": new_sal["predicted_salary_min"],
            "salary_max": new_sal["predicted_salary_max"],
            "readiness_pct": new_ready,
            "qualified_jobs": new_qualified,
            "qualified_jobs_pct": round(new_qualified / total_role_jobs * 100.0, 1),
            "shap_breakdown": new_sal["shap_breakdown"],
        },
        "delta": {
            "salary_delta_usd": new_sal["predicted_salary_mid"] - base_sal["predicted_salary_mid"],
            "readiness_delta_pct": round(new_ready - base_ready, 1),
            "jobs_unlocked_count": new_qualified - base_qualified,
            "jobs_unlocked_pct": round((new_qualified - base_qualified) / total_role_jobs * 100.0, 1),
        },
    }


def generate_career_roadmap(
    *,
    current_skills: list[str],
    target_role: str,
    seniority: str = "Mid",
    location: str = "Remote (US)",
    remote_type: str = "Remote",
    profile_id: str | None = None,
    persist: bool = True,
) -> dict[str, Any]:
    reg = get_ml_registry()
    taxonomy = get_taxonomy_service()
    role_profiles = reg.role_profiles

    # Match exact or partial target role name
    role_prof = role_profiles.get(target_role)
    if role_prof is None:
        for k, v in role_profiles.items():
            if target_role.lower() in k.lower():
                role_prof = v
                break
    if role_prof is None:
        role_prof = role_profiles.get("Full-Stack Engineering") or next(iter(role_profiles.values()))

    resolved_role = role_prof["role_family"]
    current_set = set(current_skills)
    req_skills = role_prof.get("skills", [])

    # Readiness & matched vs missing
    total_w = sum(s["prevalence_pct"] for s in req_skills) or 1.0
    matched_skills = [s for s in req_skills if s["skill"] in current_set]
    missing_skills = [s for s in req_skills if s["skill"] not in current_set]
    readiness_score = round(
        sum(s["prevalence_pct"] for s in matched_skills) / total_w * 100.0, 1
    )

    # Precompute baseline for counterfactual ROI of each missing skill
    df = reg.jobs_df
    role_df = df[df["role_family"] == resolved_role]
    role_skill_sets = [set(sks) for sks in role_df["extracted_skills"]]
    total_role_jobs = max(len(role_skill_sets), 1)
    base_qualified = _count_qualified_jobs(role_skill_sets, current_set, threshold=0.50)

    base_sal = reg.predict_salary_with_shap(
        skills=sorted(current_set),
        role_family=resolved_role,
        seniority=seniority,
        location=location,
        remote_type=remote_type,
        top_n_factors=5,
    )["predicted_salary_mid"]

    # Lookup momentum from Holt-Winters forecasts
    fc_map = {s["skill"]: s for s in reg.skill_forecasts.get("skills", [])}
    graph_nodes_map = {n["id"]: n for n in reg.skill_graph.get("nodes", [])}

    roi_items: list[dict[str, Any]] = []
    for item in missing_skills[:12]:
        sk = item["skill"]
        new_set = current_set | {sk}
        sim_sal = reg.predict_salary_with_shap(
            skills=sorted(new_set),
            role_family=resolved_role,
            seniority=seniority,
            location=location,
            remote_type=remote_type,
            top_n_factors=3,
        )["predicted_salary_mid"]
        sal_delta = sim_sal - base_sal
        new_qual = _count_qualified_jobs(role_skill_sets, new_set, threshold=0.50)
        jobs_delta = new_qual - base_qualified
        jobs_delta_pct = round(jobs_delta / total_role_jobs * 100.0, 1)
        hours = int(item.get("estimated_hours", 25))
        # ROI blends salary delta, job unlock %, prevalence, and time efficiency
        roi_score = round(
            (max(0, sal_delta) / 1000.0) * 1.4
            + max(0.0, jobs_delta_pct) * 2.2
            + (item["prevalence_pct"] / 10.0)
            - (hours / 40.0),
            1,
        )
        fc_info = fc_map.get(sk, {})
        g_info = graph_nodes_map.get(sk, {})
        roi_items.append(
            {
                "skill": sk,
                "priority": item["priority"],
                "category": item["category"],
                "tier": item["tier"],
                "prevalence_pct": item["prevalence_pct"],
                "estimated_hours": hours,
                "prerequisites": item.get("prerequisites", []),
                "salary_delta_usd": sal_delta,
                "jobs_unlocked_count": jobs_delta,
                "jobs_unlocked_pct": jobs_delta_pct,
                "roi_score": max(1.0, roi_score),
                "momentum": fc_info.get("momentum", "Stable"),
                "yoy_growth_pct": fc_info.get("yoy_growth_pct", 0.0),
                "pagerank": g_info.get("pagerank", 0.0),
            }
        )

    roi_items.sort(key=lambda x: -x["roi_score"])

    # ------------------------------------------------------------------
    # Build Sequenced Dependency DAG (NetworkX) -> React Flow Nodes & Edges
    # ------------------------------------------------------------------
    top_targets = roi_items[:8]
    target_names = {r["skill"] for r in top_targets}
    roi_by_name = {r["skill"]: r for r in roi_items}

    dag = nx.DiGraph()
    # Include missing target skills + their immediate prerequisites (whether owned or missing)
    for r in top_targets:
        sk = r["skill"]
        dag.add_node(sk, status="gap")
        for pre in r.get("prerequisites", []):
            if pre in taxonomy.by_canonical:
                if pre not in dag:
                    dag.add_node(pre, status="owned" if pre in current_set else "prereq_gap")
                dag.add_edge(pre, sk, edge_type="prerequisite")

    # Add up to 4 already-owned core skills as grounding anchor nodes if not already present
    for m in matched_skills[:4]:
        sk = m["skill"]
        if sk not in dag:
            dag.add_node(sk, status="owned")

    # Add strong PMI synergy edges among nodes in the roadmap for rich visualization
    for e in reg.skill_graph.get("cooccurrence_edges", []):
        u, v = e["source"], e["target"]
        if u in dag and v in dag and not dag.has_edge(u, v) and not dag.has_edge(v, u):
            if e["pmi"] >= 0.85:
                # Orient owned -> gap, or foundational -> advanced
                u_owned = u in current_set
                v_owned = v in current_set
                if u_owned and not v_owned:
                    dag.add_edge(u, v, edge_type="synergy", pmi=e["pmi"])
                elif v_owned and not u_owned:
                    dag.add_edge(v, u, edge_type="synergy", pmi=e["pmi"])

    # Assign topological stages (Stage 0 = Owned Foundation, Stage 1..3 = Learning Milestones)
    stage_map: dict[str, int] = {}
    for node in dag.nodes():
        if node in current_set:
            stage_map[node] = 0
        else:
            prereqs = taxonomy.by_canonical.get(node, {}).get("prerequisites", [])
            missing_prereqs = [p for p in prereqs if p not in current_set and p in dag]
            tier = taxonomy.by_canonical.get(node, {}).get("tier", "Intermediate")
            if missing_prereqs:
                stage_map[node] = 2 if tier != "Advanced" and tier != "Specialized" else 3
            elif tier in ("Advanced", "Specialized"):
                stage_map[node] = 2
            else:
                stage_map[node] = 1

    # Lay out React Flow node positions cleanly left-to-right by stage column
    stage_buckets: dict[int, list[str]] = {0: [], 1: [], 2: [], 3: []}
    for node, stg in stage_map.items():
        stage_buckets.setdefault(stg, []).append(node)

    stage_labels = {
        0: "Your Current Foundation",
        1: "Stage 1 · High-ROI Quick Wins",
        2: "Stage 2 · Core Role Mastery",
        3: "Stage 3 · Advanced Specialization",
    }

    rf_nodes = []
    for stg in sorted(stage_buckets.keys()):
        nodes_in_col = sorted(
            stage_buckets[stg],
            key=lambda n: -(roi_by_name[n]["roi_score"] if n in roi_by_name else 0.0),
        )
        for row_i, node in enumerate(nodes_in_col):
            meta = taxonomy.by_canonical.get(node, {})
            roi = roi_by_name.get(node)
            status = "owned" if node in current_set else "gap"
            rf_nodes.append(
                {
                    "id": node,
                    "position": {"x": stg * 290, "y": row_i * 125},
                    "data": {
                        "label": node,
                        "status": status,
                        "stage": stg,
                        "stage_label": stage_labels.get(stg, "Milestone"),
                        "category": meta.get("category", "Other"),
                        "tier": meta.get("tier", "Intermediate"),
                        "estimated_hours": int(meta.get("estimated_hours", 25)),
                        "salary_delta_usd": roi["salary_delta_usd"] if roi else 0,
                        "jobs_unlocked_pct": roi["jobs_unlocked_pct"] if roi else 0.0,
                        "momentum": roi["momentum"] if roi else fc_map.get(node, {}).get("momentum", "Stable"),
                        "priority": roi["priority"] if roi else ("Owned" if status == "owned" else "Prerequisite"),
                    },
                }
            )

    rf_edges = []
    for idx, (u, v, d) in enumerate(dag.edges(data=True)):
        rf_edges.append(
            {
                "id": f"e-{idx}",
                "source": u,
                "target": v,
                "edge_type": d.get("edge_type", "prerequisite"),
                "animated": d.get("edge_type") == "prerequisite",
                "label": "prereq" if d.get("edge_type") == "prerequisite" else f"PMI {d.get('pmi', '')}",
            }
        )

    total_hours = sum(r["estimated_hours"] for r in top_targets)
    combined_sim = simulate_skills_counterfactual(
        current_skills=sorted(current_set),
        skills_to_add=[r["skill"] for r in top_targets[:4]],
        target_role=resolved_role,
        seniority=seniority,
        location=location,
        remote_type=remote_type,
    )

    roadmap_id = str(uuid.uuid4())
    if persist:
        engine = get_engine()
        if engine is not None:
            with engine.begin() as conn:
                conn.execute(
                    text(
                        """
                        INSERT INTO roadmaps (
                            id, profile_id, target_role, readiness_score,
                            skill_gaps, roi_simulations, graph_nodes, graph_edges
                        ) VALUES (
                            CAST(:id AS uuid),
                            CAST(:pid AS uuid),
                            :target_role, :readiness,
                            CAST(:gaps AS jsonb), CAST(:rois AS jsonb),
                            CAST(:nodes AS jsonb), CAST(:edges AS jsonb)
                        )
                        """
                    ),
                    {
                        "id": roadmap_id,
                        "pid": profile_id,
                        "target_role": resolved_role,
                        "readiness": readiness_score,
                        "gaps": json.dumps(missing_skills[:12]),
                        "rois": json.dumps(roi_items),
                        "nodes": json.dumps(rf_nodes),
                        "edges": json.dumps(rf_edges),
                    },
                )

    return {
        "id": roadmap_id,
        "target_role": resolved_role,
        "role_median_salary_usd": role_prof.get("median_salary_usd"),
        "readiness_score": readiness_score,
        "estimated_total_hours": total_hours,
        "estimated_weeks_at_10h": max(1, round(total_hours / 10)),
        "matched_skills": matched_skills,
        "skill_gaps_roi": roi_items,
        "top_4_combined_projection": combined_sim["delta"],
        "graph_nodes": rf_nodes,
        "graph_edges": rf_edges,
        "available_roles": sorted(role_profiles.keys()),
    }
