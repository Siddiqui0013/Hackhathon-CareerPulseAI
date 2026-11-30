"""
ML Pipeline 06: Skill Co-Occurrence & Prerequisite Graph (NetworkX PMI + PageRank)
+ Target Role Skill Profiles (for fast Roadmap Generation & Counterfactual ROI).
- Builds a weighted Pointwise Mutual Information (PMI) co-occurrence graph across jobs.
- Integrates directed prerequisite edges from the canonical Tech/CS taxonomy.
- Computes PageRank, Betweenness Centrality (bridge skills), and Greedy Modularity communities.
- Saves ml/artifacts/skill_graph.json and ml/artifacts/role_profiles.json.
"""
from __future__ import annotations

from collections import Counter
from itertools import combinations
import json
import math
from pathlib import Path
import time

import networkx as nx
from networkx.algorithms.community import greedy_modularity_communities
import numpy as np
import pandas as pd

TAXONOMY_PATH = Path("d:/Hackhathon/ml/data/taxonomy/tech_skills.json")
CORPUS_PATH = Path("d:/Hackhathon/ml/data/processed/jobs_corpus.parquet")
ARTIFACTS_DIR = Path("d:/Hackhathon/ml/artifacts")


def main() -> None:
    t0 = time.perf_counter()
    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)

    tax = json.loads(TAXONOMY_PATH.read_text(encoding="utf-8"))
    tax_by_name = {s["canonical_name"]: s for s in tax["skills"]}

    df = pd.read_parquet(CORPUS_PATH)
    n_jobs = len(df)

    # 1. Count individual skill frequencies and pair co-occurrences
    skill_freq: Counter[str] = Counter()
    pair_freq: Counter[tuple[str, str]] = Counter()
    skill_salary_acc: dict[str, list[int]] = {}

    for _, r in df.iterrows():
        raw_skills = r["extracted_skills"]
        sks = sorted(set(raw_skills.tolist() if hasattr(raw_skills, "tolist") else (raw_skills or [])))
        sal = int(r["salary_mid"]) if pd.notna(r["salary_mid"]) else None
        for s in sks:
            skill_freq[s] += 1
            if sal is not None:
                skill_salary_acc.setdefault(s, []).append(sal)
        for a, b in combinations(sks, 2):
            pair_freq[(a, b)] += 1

    # 2. Build weighted PMI co-occurrence graph
    G = nx.Graph()
    for sk, count in skill_freq.items():
        if count < 10:
            continue
        meta = tax_by_name.get(sk, {})
        sals = skill_salary_acc.get(sk, [])
        G.add_node(
            sk,
            category=meta.get("category", "Other"),
            tier=meta.get("tier", "Intermediate"),
            estimated_hours=int(meta.get("estimated_hours", 25)),
            prerequisites=meta.get("prerequisites", []),
            job_count=int(count),
            prevalence_pct=round((count / n_jobs) * 100.0, 2),
            median_salary_usd=int(round(float(np.median(sals)), -2)) if sals else None,
        )

    for (a, b), co_count in pair_freq.items():
        if co_count < 15 or a not in G or b not in G:
            continue
        p_ab = co_count / n_jobs
        p_a = skill_freq[a] / n_jobs
        p_b = skill_freq[b] / n_jobs
        pmi = math.log2(p_ab / max(p_a * p_b, 1e-12))
        if pmi > 0.25:
            G.add_edge(
                a,
                b,
                pmi=round(pmi, 3),
                co_occurrences=int(co_count),
                weight=round(pmi * math.log1p(co_count), 3),
                edge_type="co_occurrence",
            )

    # 3. Graph analytics: PageRank, Betweenness Centrality, Communities
    pagerank = nx.pagerank(G, weight="weight") if G.number_of_edges() > 0 else {}
    betweenness = nx.betweenness_centrality(G, normalized=True) if G.number_of_edges() > 0 else {}
    communities = list(greedy_modularity_communities(G, weight="weight")) if G.number_of_edges() > 0 else []
    modularity = (
        round(float(nx.algorithms.community.modularity(G, communities, weight="weight")), 4)
        if communities
        else 0.0
    )

    comm_map: dict[str, int] = {}
    for idx, comm in enumerate(communities):
        for node in comm:
            comm_map[node] = idx

    nodes_out = []
    for n, data in G.nodes(data=True):
        nodes_out.append(
            {
                "id": n,
                **data,
                "pagerank": round(float(pagerank.get(n, 0.0)), 5),
                "betweenness": round(float(betweenness.get(n, 0.0)), 5),
                "community_id": comm_map.get(n, -1),
                "degree": int(G.degree(n)),
            }
        )
    nodes_out.sort(key=lambda x: -x["pagerank"])

    # Combine top PMI edges + explicit directed prerequisite edges
    edges_out = []
    for u, v, d in G.edges(data=True):
        edges_out.append(
            {
                "source": u,
                "target": v,
                "pmi": d["pmi"],
                "co_occurrences": d["co_occurrences"],
                "weight": d["weight"],
                "edge_type": "co_occurrence",
            }
        )

    prereq_edges = []
    for s in tax["skills"]:
        target = s["canonical_name"]
        for pre in s.get("prerequisites", []):
            if pre in tax_by_name:
                prereq_edges.append({"source": pre, "target": target, "edge_type": "prerequisite"})

    graph_payload = {
        "metrics": {
            "num_nodes": G.number_of_nodes(),
            "num_cooccurrence_edges": G.number_of_edges(),
            "num_prerequisite_edges": len(prereq_edges),
            "num_communities": len(communities),
            "modularity_score": modularity,
            "density": round(float(nx.density(G)), 4),
            "top_pagerank_skills": [n["id"] for n in nodes_out[:10]],
            "top_bridge_skills": [
                n["id"] for n in sorted(nodes_out, key=lambda x: -x["betweenness"])[:10]
            ],
        },
        "nodes": nodes_out,
        "cooccurrence_edges": sorted(edges_out, key=lambda x: -x["weight"])[:1200],
        "prerequisite_edges": prereq_edges,
    }
    (ARTIFACTS_DIR / "skill_graph.json").write_text(
        json.dumps(graph_payload, indent=2), encoding="utf-8"
    )

    # 4. Build Target Role Skill Profiles (for Roadmap & Gap Engine)
    role_profiles = {}
    for role_family, grp in df.groupby("role_family"):
        if len(grp) < 15:
            continue
        r_total = len(grp)
        r_counts = Counter(s for sks in grp["extracted_skills"] for s in sks)
        sals = grp["salary_mid"].dropna()
        skill_reqs = []
        for sk, cnt in r_counts.most_common(25):
            prev = cnt / r_total
            if prev < 0.08:
                continue
            meta = tax_by_name.get(sk, {})
            # Importance blends role prevalence + global PageRank
            importance = round(prev * 0.75 + min(1.0, pagerank.get(sk, 0.0) * 20.0) * 0.25, 3)
            skill_reqs.append(
                {
                    "skill": sk,
                    "prevalence_pct": round(prev * 100.0, 1),
                    "priority": "Core" if prev >= 0.45 else ("High" if prev >= 0.22 else "Differentiator"),
                    "importance_score": importance,
                    "category": meta.get("category", "Other"),
                    "tier": meta.get("tier", "Intermediate"),
                    "estimated_hours": int(meta.get("estimated_hours", 25)),
                    "prerequisites": meta.get("prerequisites", []),
                }
            )
        role_profiles[str(role_family)] = {
            "role_family": str(role_family),
            "job_count": int(r_total),
            "median_salary_usd": int(round(float(sals.median()), -2)) if len(sals) else None,
            "p25_salary_usd": int(round(float(sals.quantile(0.25)), -2)) if len(sals) else None,
            "p75_salary_usd": int(round(float(sals.quantile(0.75)), -2)) if len(sals) else None,
            "avg_skills_required": round(float(grp["extracted_skills"].apply(len).mean()), 1),
            "skills": skill_reqs,
        }

    (ARTIFACTS_DIR / "role_profiles.json").write_text(
        json.dumps(role_profiles, indent=2), encoding="utf-8"
    )
    print(
        f"Pipeline 06 complete: {G.number_of_nodes()} nodes, {G.number_of_edges()} PMI edges, "
        f"{len(communities)} communities (modularity={modularity}), {len(role_profiles)} role profiles "
        f"in {time.perf_counter() - t0:.1f}s."
    )


if __name__ == "__main__":
    main()
