from dataclasses import dataclass
from typing import Any
import httpx
from openai import OpenAI

from app.core.config import get_settings


@dataclass
class LLMResponse:
    content: str
    provider: str
    model: str
    tool_calls: list[dict[str, Any]]


class LLMRouter:
    """Routes chat completions to Groq Free API first, with automatic fallback to local Ollama."""

    GROQ_BASE_URL = "https://api.groq.com/openai/v1"

    def __init__(self) -> None:
        self.settings = get_settings()

    def check_ollama_available(self) -> bool:
        if not self.settings.enable_ollama_fallback:
            return False
        base = self.settings.ollama_base_url.rstrip("/").removesuffix("/v1")
        try:
            resp = httpx.get(f"{base}/api/tags", timeout=1.5)
            return resp.status_code == 200
        except Exception:
            return False

    def status(self) -> dict[str, Any]:
        return {
            "primary_provider": "groq",
            "primary_model": self.settings.groq_model,
            "primary_configured": self.settings.is_groq_configured,
            "fallback_provider": "ollama",
            "fallback_model": self.settings.ollama_model,
            "fallback_enabled": self.settings.enable_ollama_fallback,
            "fallback_reachable": self.check_ollama_available(),
        }

    def chat(
        self,
        messages: list[dict[str, Any]],
        tools: list[dict[str, Any]] | None = None,
        temperature: float = 0.3,
    ) -> LLMResponse:
        errors: list[str] = []

        if self.settings.is_groq_configured:
            groq_candidates = [self.settings.groq_model]
            for backup in ("openai/gpt-oss-20b", "qwen/qwen3.8-27b"):
                if backup not in groq_candidates:
                    groq_candidates.append(backup)
            client = OpenAI(
                api_key=self.settings.groq_api_key,
                base_url=self.GROQ_BASE_URL,
                timeout=30.0,
            )
            for model_id in groq_candidates:
                try:
                    kwargs: dict[str, Any] = {
                        "model": model_id,
                        "messages": messages,
                        "temperature": temperature,
                    }
                    if tools:
                        kwargs["tools"] = tools
                        kwargs["tool_choice"] = "auto"
                    resp = client.chat.completions.create(**kwargs)
                    msg = resp.choices[0].message
                    parsed_tools = [
                        {
                            "id": tc.id,
                            "name": tc.function.name,
                            "arguments": tc.function.arguments,
                        }
                        for tc in (msg.tool_calls or [])
                    ]
                    return LLMResponse(
                        content=msg.content or "",
                        provider="groq",
                        model=model_id,
                        tool_calls=parsed_tools,
                    )
                except Exception as exc:
                    errors.append(f"Groq({model_id}) failed: {exc}")

        if self.settings.enable_ollama_fallback:
            try:
                client = OpenAI(
                    api_key="ollama",
                    base_url=self.settings.ollama_base_url,
                    timeout=60.0,
                )
                kwargs = {
                    "model": self.settings.ollama_model,
                    "messages": messages,
                    "temperature": temperature,
                }
                if tools:
                    kwargs["tools"] = tools
                resp = client.chat.completions.create(**kwargs)
                msg = resp.choices[0].message
                parsed_tools = [
                    {
                        "id": tc.id,
                        "name": tc.function.name,
                        "arguments": tc.function.arguments,
                    }
                    for tc in (msg.tool_calls or [])
                ]
                return LLMResponse(
                    content=msg.content or "",
                    provider="ollama",
                    model=self.settings.ollama_model,
                    tool_calls=parsed_tools,
                )
            except Exception as exc:
                errors.append(f"Ollama fallback failed: {exc}")

        raise RuntimeError(
            "No LLM provider available. Configure GROQ_API_KEY in backend/.env or start local Ollama. "
            + " | ".join(errors)
        )
