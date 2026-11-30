from functools import lru_cache
import json
import re
from pathlib import Path
from typing import Any

from app.core.config import get_settings


class SkillTaxonomyService:
    """Loads the canonical Tech/CS skill ontology and performs alias-aware skill extraction."""

    def __init__(self, taxonomy_path: Path) -> None:
        self.taxonomy_path = taxonomy_path
        self.skills: list[dict[str, Any]] = []
        self.by_canonical: dict[str, dict[str, Any]] = {}
        self.alias_patterns: list[tuple[re.Pattern[str], str]] = []
        self._load()

    def _load(self) -> None:
        if not self.taxonomy_path.exists():
            return
        data = json.loads(self.taxonomy_path.read_text(encoding="utf-8"))
        self.skills = data.get("skills", [])
        seen_patterns: set[tuple[str, str]] = set()
        raw_pairs: list[tuple[str, str]] = []

        for item in self.skills:
            canonical = item["canonical_name"]
            self.by_canonical[canonical] = item
            terms = [canonical, *item.get("aliases", [])]
            for term in terms:
                clean = term.strip()
                if not clean:
                    continue
                key = (clean.lower(), canonical)
                if key not in seen_patterns:
                    seen_patterns.add(key)
                    raw_pairs.append((clean, canonical))

        # Match longer multi-word aliases first (e.g., "scikit-learn" before "r")
        raw_pairs.sort(key=lambda x: len(x[0]), reverse=True)
        for term, canonical in raw_pairs:
            escaped = re.escape(term)
            # Word-boundary safe for symbols like C++, C#, Node.js, .NET
            pattern = re.compile(rf"(?<![A-Za-z0-9_]){escaped}(?![A-Za-z0-9_])", re.IGNORECASE)
            self.alias_patterns.append((pattern, canonical))

    def extract_skills(self, text: str) -> list[str]:
        if not text:
            return []
        found: list[str] = []
        seen: set[str] = set()
        for pattern, canonical in self.alias_patterns:
            if canonical in seen:
                continue
            if pattern.search(text):
                seen.add(canonical)
                found.append(canonical)
        return sorted(found)

    def summary(self) -> dict[str, Any]:
        categories: dict[str, int] = {}
        for item in self.skills:
            cat = item.get("category", "Other")
            categories[cat] = categories.get(cat, 0) + 1
        return {
            "total_skills": len(self.skills),
            "categories": dict(sorted(categories.items())),
        }


@lru_cache
def get_taxonomy_service() -> SkillTaxonomyService:
    settings = get_settings()
    path = Path(settings.ml_data_dir) / "taxonomy" / "tech_skills.json"
    return SkillTaxonomyService(path)
