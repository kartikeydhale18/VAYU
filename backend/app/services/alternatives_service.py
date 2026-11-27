"""Service for loading and filtering grounded Indian sustainability & clean-air alternatives."""

import json
from functools import lru_cache
from pathlib import Path
from typing import Any, Dict, List, Optional

_DATA_PATH = Path(__file__).resolve().parents[1] / "data" / "alternatives.json"


@lru_cache(maxsize=1)
def _load_alternatives() -> List[Dict[str, Any]]:
    with _DATA_PATH.open("r", encoding="utf-8") as fh:
        return json.load(fh)


def search_alternatives(
    budget_tier: Optional[str] = None,
    category: Optional[str] = None,
    query: Optional[str] = None,
) -> List[Dict[str, Any]]:
    """Filter Indian alternatives by budget_tier, category, and keyword query."""
    items = _load_alternatives()

    if budget_tier:
        tier = budget_tier.strip().lower()
        items = [item for item in items if item.get("budget_tier") == tier]

    if category:
        cat = category.strip().lower()
        items = [item for item in items if item.get("category") == cat]

    if query:
        q = query.strip().lower()
        items = [
            item
            for item in items
            if q in item.get("name", "").lower()
            or q in item.get("impact_summary", "").lower()
            or q in item.get("caveat", "").lower()
        ]

    return items
