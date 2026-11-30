from __future__ import annotations

from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.services.ml_registry import get_ml_registry
from app.services.roadmap_service import (
    generate_career_roadmap,
    simulate_skills_counterfactual,
)

router = APIRouter(prefix="/api/roadmap", tags=["04. Skill Gap & Career Roadmap"])


class RoadmapRequest(BaseModel):
    current_skills: list[str] = Field(default_factory=list)
    target_role: str = "AI / LLM Engineering"
    seniority: str = "Mid"
    location: str = "Remote (US)"
    remote_type: str = "Remote"
    profile_id: str | None = None
    persist: bool = True


class SimulateSkillRequest(BaseModel):
    current_skills: list[str] = Field(default_factory=list)
    skills_to_add: list[str] = Field(default_factory=list)
    target_role: str = "AI / LLM Engineering"
    seniority: str = "Mid"
    location: str = "Remote (US)"
    remote_type: str = "Remote"


@router.get("/roles")
def list_target_roles() -> dict:
    reg = get_ml_registry()
    roles = [
        {
            "role_family": k,
            "job_count": v["job_count"],
            "median_salary_usd": v["median_salary_usd"],
            "avg_skills_required": v["avg_skills_required"],
        }
        for k, v in sorted(reg.role_profiles.items())
    ]
    return {"roles": roles}


@router.post("/generate")
def generate_roadmap(req: RoadmapRequest) -> dict:
    return generate_career_roadmap(**req.model_dump())


@router.post("/simulate")
def simulate_what_if(req: SimulateSkillRequest) -> dict:
    return simulate_skills_counterfactual(**req.model_dump())
