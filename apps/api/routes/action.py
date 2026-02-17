from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from apps.api.workflow_runner import stream_generator_wrapper
import uuid

router = APIRouter()

class ActionRequest(BaseModel):
    query: str
    project_id: str | None = None
    files: list[str] = []

@router.post("/")
async def analyze_action(request: ActionRequest):
    """
    Analyzes user intent and executes the recommended workflow in a single step.
    Consolidates intent analysis and execution into one streaming response.
    """
    try:
        return StreamingResponse(
            stream_generator_wrapper(
                intent=request.query,
                project_id=request.project_id,
                entry_point="router"
            ),
            media_type="application/x-ndjson",
            headers={
                "X-Accel-Buffering": "no",
                "Cache-Control": "no-cache",
                "Connection": "keep-alive"
            }
        )
        
    except Exception as e:
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))
