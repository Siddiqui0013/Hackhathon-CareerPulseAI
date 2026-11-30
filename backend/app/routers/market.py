from __future__ import annotations

from fastapi import APIRouter

from app.services.market_service import (
    get_career_landscape,
    get_market_overview,
    get_skill_trends,
)

router = APIRouter(prefix="/api/market", tags=["02. Job Market Intelligence"])


@router.get("/overview")
def market_overview() -> dict:
    return get_market_overview()


@router.get("/landscape")
def career_landscape(role_family: str | None = None, seniority: str | None = None) -> dict:
    return get_career_landscape(role_family=role_family, seniority=seniority)


@router.get("/trends")
def skill_trends(
    momentum: str | None = None,
    search: str | None = None,
    limit: int = 30,
) -> dict:
    return get_skill_trends(momentum=momentum, search=search, limit=min(limit, 120))
