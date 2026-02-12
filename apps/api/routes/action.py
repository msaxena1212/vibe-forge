from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from apps.api.workflow_runner import stream_generator_wrapper

router = APIRouter()

class ActionRequest(BaseModel):
    query: str
    project_id: str | None = None
    files: list[str] = []

@router.post("/")
async def analyze_action(request: ActionRequest):
    """
    Unified entry point for all user actions.
    Runs the full workflow starting from the Router agent.
    Returns a stream of events including status, reasoning, and results.
    """
    return StreamingResponse(
        stream_generator_wrapper(
            intent=request.query,
            project_id=request.project_id,
            entry_point="router"
        ),
        media_type="application/x-ndjson"
    )
