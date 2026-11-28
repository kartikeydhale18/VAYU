from typing import Optional
from pydantic import BaseModel, Field


class ChatStreamRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=500)
    from_screen: str = Field(default="overview", max_length=40)
    demo_smog: bool = False


class CriticVerdict(BaseModel):
    approved: bool
    issue: Optional[str] = None
