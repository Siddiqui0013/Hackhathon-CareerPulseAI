"""
Module 05: Grounded RAG + Tool-Calling AI Career Advisor
- Uses LLMRouter (Groq Llama 3.3 70B primary -> Local Ollama qwen2.5:3b automatic fallback).
- Executes live tool calls against our ML models & Supabase pgvector:
  1) predict_salary_and_shap
  2) search_matching_jobs
  3) simulate_skill_roi
  4) get_skill_market_trends
- Persists chat history + transparent tool-call traces to Supabase `advisor_messages`.
"""
from __future__ import annotations

import json
from typing import Any

from sqlalchemy import text

from app.core.database import get_engine
from app.core.llm_router import LLMRouter
from app.services.market_service import get_skill_trends
from app.services.matching_service import match_jobs_for_profile
from app.services.ml_registry import get_ml_registry
from app.services.roadmap_service import simulate_skills_counterfactual

MODE_INSTRUCTIONS: dict[str, str] = {
    "general": "Act as a pragmatic, data-driven tech career strategist. Cite exact numbers returned by your ML tools.",
    "resume_critique": "Focus on ATS optimization, quantifiable bullet rewrites, and positioning high-SHAP skills prominently.",
    "mock_interview": "Act as a senior technical interviewer for the user's target role. Ask targeted questions grounded in their skill gaps, then give sharp feedback.",
    "salary_negotiation": "Coach the user on compensation negotiation using their exact LightGBM predicted salary bands and SHAP skill premiums.",
    "career_pivot": "Design a realistic step-by-step transition strategy into the target role using counterfactual Skill ROI and market trend forecasts.",
}

ADVISOR_TOOLS: list[dict[str, Any]] = [
    {
        "type": "function",
        "function": {
            "name": "predict_salary_and_shap",
            "description": "Predict market salary range (p15/mid/p85 USD) and top SHAP dollar drivers using the trained LightGBM model.",
            "parameters": {
                "type": "object",
                "properties": {
                    "skills": {"type": "array", "items": {"type": "string"}},
                    "role_family": {"type": "string"},
                    "seniority": {"type": "string", "enum": ["Junior", "Mid", "Senior", "Staff/Principal"]},
                    "location": {"type": "string"},
                },
                "required": ["skills", "role_family"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "search_matching_jobs",
            "description": "Run hybrid pgvector + BM25 search across 4,542 tech jobs to find top matches for a candidate's skills and target role.",
            "parameters": {
                "type": "object",
                "properties": {
                    "skills": {"type": "array", "items": {"type": "string"}},
                    "target_role": {"type": "string"},
                    "seniority": {"type": "string"},
                    "remote_preference": {"type": "string"},
                    "min_salary": {"type": "integer"},
                    "limit": {"type": "integer"},
                },
                "required": ["skills"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "simulate_skill_roi",
            "description": "Run counterfactual ML simulation calculating exact +$ salary increase and +% more jobs unlocked when adding specific skills.",
            "parameters": {
                "type": "object",
                "properties": {
                    "current_skills": {"type": "array", "items": {"type": "string"}},
                    "skills_to_add": {"type": "array", "items": {"type": "string"}},
                    "target_role": {"type": "string"},
                    "seniority": {"type": "string"},
                },
                "required": ["current_skills", "skills_to_add", "target_role"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_skill_market_trends",
            "description": "Fetch 6-month Holt-Winters demand forecasts, YoY growth %, and Emerging/Rising/Cooling status for tech skills.",
            "parameters": {
                "type": "object",
                "properties": {
                    "search": {"type": "string"},
                    "momentum": {"type": "string", "enum": ["All", "Emerging", "Rising", "Stable", "Cooling"]},
                    "limit": {"type": "integer"},
                },
            },
        },
    },
]


def _execute_tool(name: str, raw_args: str, fallback_context: dict[str, Any]) -> tuple[str, dict[str, Any]]:
    try:
        args = json.loads(raw_args) if raw_args else {}
    except json.JSONDecodeError:
        args = {}

    reg = get_ml_registry()

    if name == "predict_salary_and_shap":
        res = reg.predict_salary_with_shap(
            skills=args.get("skills") or fallback_context.get("skills", []),
            role_family=args.get("role_family") or fallback_context.get("target_role", "Software Engineering"),
            seniority=args.get("seniority") or fallback_context.get("seniority", "Mid"),
            location=args.get("location") or fallback_context.get("location", "Remote (US)"),
            top_n_factors=6,
        )
        return f"Predicted salary ${res['predicted_salary_mid']:,} via LightGBM + SHAP", res

    if name == "search_matching_jobs":
        res = match_jobs_for_profile(
            skills=args.get("skills") or fallback_context.get("skills", []),
            target_role=args.get("target_role") or fallback_context.get("target_role", ""),
            seniority=args.get("seniority") or fallback_context.get("seniority", "Mid"),
            remote_preference=args.get("remote_preference"),
            min_salary=args.get("min_salary"),
            limit=min(int(args.get("limit", 5)), 8),
        )
        compact = {
            "retrieval_engine": res["retrieval_engine"],
            "top_matches": [
                {
                    "title": m["title"],
                    "company": m["company"],
                    "salary_mid": m["salary_mid"],
                    "remote_type": m["remote_type"],
                    "match_score": m["match_score"],
                    "missing_skills": m["missing_skills"][:4],
                }
                for m in res["matches"]
            ],
        }
        return f"Searched 4,542 jobs ({res['retrieval_engine']})", compact

    if name == "simulate_skill_roi":
        res = simulate_skills_counterfactual(
            current_skills=args.get("current_skills") or fallback_context.get("skills", []),
            skills_to_add=args.get("skills_to_add") or [],
            target_role=args.get("target_role") or fallback_context.get("target_role", "Full-Stack Engineering"),
            seniority=args.get("seniority") or fallback_context.get("seniority", "Mid"),
            location=fallback_context.get("location", "Remote (US)"),
        )
        compact = {
            "added_skills": res["added_skills"],
            "estimated_hours": res["estimated_learning_hours"],
            "baseline_salary": res["baseline"]["salary_mid"],
            "simulated_salary": res["simulated"]["salary_mid"],
            "delta": res["delta"],
        }
        return f"Simulated ROI for {', '.join(res['added_skills']) or 'skills'}", compact

    if name == "get_skill_market_trends":
        res = get_skill_trends(
            momentum=args.get("momentum"),
            search=args.get("search"),
            limit=min(int(args.get("limit", 8)), 12),
        )
        compact = {
            "skills": [
                {
                    "skill": s["skill"],
                    "momentum": s["momentum"],
                    "yoy_growth_pct": s["yoy_growth_pct"],
                    "current_share_pct": s["current_share_pct"],
                    "projected_6m_share_pct": s["projected_6m_share_pct"],
                }
                for s in res["skills"]
            ]
        }
        return f"Queried Holt-Winters forecasts ({len(compact['skills'])} skills)", compact

    return f"Unknown tool {name}", {"error": "Unsupported tool"}


def run_advisor_turn(
    *,
    message: str,
    session_id: str,
    mode: str = "general",
    profile_context: dict[str, Any] | None = None,
    history: list[dict[str, str]] | None = None,
    profile_id: str | None = None,
) -> dict[str, Any]:
    router = LLMRouter()
    ctx = profile_context or {}
    mode_prompt = MODE_INSTRUCTIONS.get(mode, MODE_INSTRUCTIONS["general"])

    profile_summary = (
        f"Candidate Name: {ctx.get('name', 'User')}\n"
        f"Current Title: {ctx.get('current_title', 'Not specified')}\n"
        f"Target Role: {ctx.get('target_role', 'Software Engineering')}\n"
        f"Seniority: {ctx.get('seniority', 'Mid')} ({ctx.get('years_exp', 2)} yrs)\n"
        f"Location: {ctx.get('location', 'Remote (US)')}\n"
        f"Verified Skills: {', '.join(ctx.get('skills', [])) or 'None provided yet'}\n"
        f"Predicted Market Value: ${ctx.get('predicted_salary_mid', 0):,} "
        f"(ATS Score: {ctx.get('ats_score', 'N/A')}/100)"
    )

    system_prompt = (
        "You are CareerPulse AI, an expert career intelligence advisor backed by real ML models "
        "(LightGBM + SHAP salary regression, pgvector + BM25 hybrid job search over 4,542 jobs, "
        "Holt-Winters skill demand forecasting, and NetworkX counterfactual Skill ROI).\n"
        f"Mode Directive: {mode_prompt}\n\n"
        f"Current User Context:\n{profile_summary}\n\n"
        "Rules:\n"
        "- Use your tools whenever the user asks about salary, skill ROI, job matches, or market trends so your advice is grounded in live ML data.\n"
        "- Be concise, structured (markdown bullet points / bold key figures), and actionable.\n"
        "- Never invent fake salary statistics when a tool can compute them."
    )

    messages: list[dict[str, Any]] = [{"role": "system", "content": system_prompt}]
    for h in (history or [])[-8:]:
        if h.get("role") in ("user", "assistant") and h.get("content"):
            messages.append({"role": h["role"], "content": h["content"]})
    messages.append({"role": "user", "content": message})

    tool_traces: list[dict[str, Any]] = []
    provider_used = "unknown"
    model_used = "unknown"
    final_content = ""

    # Agentic tool-calling loop (up to 3 rounds)
    for _ in range(3):
        llm_resp = router.chat(messages=messages, tools=ADVISOR_TOOLS, temperature=0.3)
        provider_used = llm_resp.provider
        model_used = llm_resp.model

        if not llm_resp.tool_calls:
            final_content = llm_resp.content
            break

        # Append assistant tool-call message
        messages.append(
            {
                "role": "assistant",
                "content": llm_resp.content or None,
                "tool_calls": [
                    {
                        "id": tc["id"],
                        "type": "function",
                        "function": {"name": tc["name"], "arguments": tc["arguments"]},
                    }
                    for tc in llm_resp.tool_calls
                ],
            }
        )

        for tc in llm_resp.tool_calls:
            summary_label, tool_output = _execute_tool(tc["name"], tc["arguments"], ctx)
            tool_traces.append(
                {
                    "tool": tc["name"],
                    "summary": summary_label,
                    "output_preview": tool_output,
                }
            )
            messages.append(
                {
                    "role": "tool",
                    "tool_call_id": tc["id"],
                    "content": json.dumps(tool_output)[:3500],
                }
            )
    else:
        # Final synthesis call if loop hit max tool rounds
        llm_resp = router.chat(messages=messages, tools=None, temperature=0.3)
        provider_used = llm_resp.provider
        model_used = llm_resp.model
        final_content = llm_resp.content

    # Persist user + assistant messages in Supabase advisor_messages
    engine = get_engine()
    if engine is not None:
        try:
            with engine.begin() as conn:
                conn.execute(
                    text(
                        """
                        INSERT INTO advisor_messages (profile_id, session_id, role, content, tool_calls, provider_used)
                        VALUES (CAST(:pid AS uuid), :sid, 'user', :msg, '[]'::jsonb, NULL)
                        """
                    ),
                    {"pid": profile_id, "sid": session_id, "msg": message},
                )
                conn.execute(
                    text(
                        """
                        INSERT INTO advisor_messages (profile_id, session_id, role, content, tool_calls, provider_used)
                        VALUES (CAST(:pid AS uuid), :sid, 'assistant', :msg, CAST(:tc AS jsonb), :prov)
                        """
                    ),
                    {
                        "pid": profile_id,
                        "sid": session_id,
                        "msg": final_content,
                        "tc": json.dumps([{"tool": t["tool"], "summary": t["summary"]} for t in tool_traces]),
                        "prov": f"{provider_used}:{model_used}",
                    },
                )
        except Exception:
            pass

    return {
        "session_id": session_id,
        "mode": mode,
        "reply": final_content,
        "provider": provider_used,
        "model": model_used,
        "tool_calls": tool_traces,
    }
