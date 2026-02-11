from fastapi import APIRouter
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from apps.api.workflow_runner import stream_generator_wrapper

router = APIRouter()

class DebugRequest(BaseModel):
    error: str
    project_id: str
    files: list[str] = []

@router.post("/")
async def debug_project(request: DebugRequest):
    """
    Endpoint for Auto-Fix / Debugging.
    Directly invokes the 'debugger' agent to fix reported errors.
    """
    return StreamingResponse(
        stream_generator_wrapper(
            intent=request.error,
            project_id=request.project_id,
            entry_point="debugger"
        ),
        media_type="application/x-ndjson"
    )
