from __future__ import annotations

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field

from app.services.ml_registry import get_ml_registry
from app.services.resume_parser import (
    DEMO_PERSONAS,
    analyze_and_save_profile,
    extract_text_from_upload,
    get_profile_by_id,
    list_recent_profiles,
)

router = APIRouter(prefix="/api/profile", tags=["01. Career Profile Intelligence"])


class AnalyzeProfileRequest(BaseModel):
    name: str = "Candidate"
    resume_text: str = ""
    manual_skills: list[str] = Field(default_factory=list)
    current_title: str | None = None
    target_role: str | None = None
    years_exp: float | None = None
    seniority: str | None = None
    location: str = "Remote (US)"
    remote_type: str = "Remote"
    persist: bool = True


class SalaryPreviewRequest(BaseModel):
    skills: list[str]
    role_family: str = "Full-Stack Engineering"
    seniority: str = "Mid"
    location: str = "Remote (US)"
    remote_type: str = "Remote"


@router.get("/demos")
def list_demo_personas() -> dict:
    return {
        "demos": [
            {
                "slug": d["slug"],
                "label": d["label"],
                "name": d["name"],
                "current_title": d["current_title"],
                "target_role": d["target_role"],
                "seniority": d["seniority"],
                "years_exp": d["years_exp"],
                "location": d["location"],
            }
            for d in DEMO_PERSONAS.values()
        ]
    }


@router.post("/load-demo/{slug}")
def load_demo_persona(slug: str) -> dict:
    demo = DEMO_PERSONAS.get(slug)
    if not demo:
        raise HTTPException(status_code=404, detail=f"Unknown demo persona '{slug}'.")
    return analyze_and_save_profile(
        name=demo["name"],
        resume_text=demo["resume_text"],
        current_title=demo["current_title"],
        target_role=demo["target_role"],
        years_exp=demo["years_exp"],
        seniority=demo["seniority"],
        location=demo["location"],
        remote_type=demo["remote_type"],
        persist=True,
    )


@router.post("/analyze")
def analyze_profile(req: AnalyzeProfileRequest) -> dict:
    if not req.resume_text.strip() and not req.manual_skills:
        raise HTTPException(
            status_code=400, detail="Provide either resume_text or at least one skill."
        )
    return analyze_and_save_profile(**req.model_dump())


@router.post("/upload-resume")
async def upload_resume(
    file: UploadFile = File(...),
    name: str = Form("Candidate"),
    target_role: str | None = Form(None),
    location: str = Form("Remote (US)"),
    remote_type: str = Form("Remote"),
    seniority: str | None = Form(None),
) -> dict:
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    text_extracted = extract_text_from_upload(file.filename or "resume.txt", content)
    if len(text_extracted.strip()) < 20:
        raise HTTPException(
            status_code=422,
            detail="Could not extract readable text from file. Upload a text-based PDF, DOCX, or TXT resume.",
        )
    return analyze_and_save_profile(
        name=name,
        resume_text=text_extracted,
        target_role=target_role,
        location=location,
        remote_type=remote_type,
        seniority=seniority,
        persist=True,
    )


@router.post("/predict-salary")
def predict_salary_preview(req: SalaryPreviewRequest) -> dict:
    reg = get_ml_registry()
    return reg.predict_salary_with_shap(
        skills=req.skills,
        role_family=req.role_family,
        seniority=req.seniority,
        location=req.location,
        remote_type=req.remote_type,
    )


@router.get("/recent")
def get_recent_profiles(limit: int = 10) -> dict:
    return {"profiles": list_recent_profiles(limit=min(limit, 30))}


@router.get("/{profile_id}")
def fetch_profile(profile_id: str) -> dict:
    prof = get_profile_by_id(profile_id)
    if not prof:
        raise HTTPException(status_code=404, detail="Profile not found.")
    return prof
