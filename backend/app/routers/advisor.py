from __future__ import annotations

from typing import Any
import uuid

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import text

from app.core.database import get_engine
from app.core.llm_router import LLMRouter
from app.services.advisor_service import run_advisor_turn

router = APIRouter(prefix="/api/advisor", tags=["05. AI Career Advisor"])


class AdvisorChatRequest(BaseModel):
    message: str
    session_id: str | None = None
    mode: str = "general"
    profile_id: str | None = None
    profile_context: dict[str, Any] = Field(default_factory=dict)
    history: list[dict[str, str]] = Field(default_factory=list)


@router.get("/status")
def advisor_engine_status() -> dict:
    return LLMRouter().status()


@router.post("/chat")
def advisor_chat(req: AdvisorChatRequest) -> dict:
    if not req.message.strip():
        raise HTTPException(status_code=400, detail="Message cannot be empty.")
    sid = req.session_id or str(uuid.uuid4())
    try:
        return run_advisor_turn(
            message=req.message,
            session_id=sid,
            mode=req.mode,
            profile_context=req.profile_context,
            history=req.history,
            profile_id=req.profile_id,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@router.get("/history/{session_id}")
def get_advisor_history(session_id: str) -> dict:
    engine = get_engine()
    if engine is None:
        return {"session_id": session_id, "messages": []}
    with engine.connect() as conn:
        rows = conn.execute(
            text(
                """
                SELECT role, content, tool_calls, provider_used, created_at
                FROM advisor_messages
                WHERE session_id = :sid
                ORDER BY created_at ASC
                """
            ),
            {"sid": session_id},
        ).fetchall()
    return {
        "session_id": session_id,
        "messages": [
            {
                "role": r[0],
                "content": r[1],
                "tool_calls": r[2],
                "provider_used": r[3],
                "created_at": r[4].isoformat() if r[4] else None,
            }
            for r in rows
        ],
    }
