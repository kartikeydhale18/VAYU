import sys
from pathlib import Path

# Ensure repository root (parent of `backend/`) is on sys.path so both
# `uvicorn backend.app.main:app` (from repo root) and `uvicorn app.main:app` (from backend/) work.
_repo_root = str(Path(__file__).resolve().parent.parent.parent)
if _repo_root not in sys.path:
    sys.path.insert(0, _repo_root)
