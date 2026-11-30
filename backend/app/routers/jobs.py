from __future__ import annotations

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.services.matching_service import match_jobs_for_profile
from app.services.resume_parser import get_profile_by_id

router = APIRouter(prefix="/api/jobs", tags=["03. Intelligent Job Matching"])


class JobMatchRequest(BaseModel):
    skills: list[str] = Field(default_factory=list)
    target_role: str = ""
    seniority: str = "Mid"
    remote_preference: str | None = None
    min_salary: int | None = None
    role_family_filter: str | None = None
    query_text: str = ""
    limit: int = 20


@router.post("/match")
def match_jobs(req: JobMatchRequest) -> dict:
    if not req.skills and not req.target_role and not req.query_text:
        raise HTTPException(
            status_code=400, detail="Provide skills, target_role, or query_text."
        )
    return match_jobs_for_profile(
        skills=req.skills,
        target_role=req.target_role,
        seniority=req.seniority,
        remote_preference=req.remote_preference,
        min_salary=req.min_salary,
        role_family_filter=req.role_family_filter,
        query_text=req.query_text,
        limit=min(req.limit, 50),
    )


@router.get("/match/{profile_id}")
def match_jobs_by_profile_id(
    profile_id: str,
    remote_preference: str | None = None,
    min_salary: int | None = None,
    role_family_filter: str | None = None,
    limit: int = 20,
) -> dict:
    prof = get_profile_by_id(profile_id)
    if not prof:
        raise HTTPException(status_code=404, detail="Profile not found.")
    return match_jobs_for_profile(
        skills=prof.get("parsed_skills") or [],
        target_role=prof.get("target_role") or "",
        seniority=prof.get("seniority") or "Mid",
        remote_preference=remote_preference,
        min_salary=min_salary,
        role_family_filter=role_family_filter,
        limit=min(limit, 50),
    )
