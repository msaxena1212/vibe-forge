from fastapi import APIRouter
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

router = APIRouter()

class DebugRequest(BaseModel):
    query: str
    project_id: str

@router.post("/")
async def debug_project(request: DebugRequest):
    from apps.api.workflow_runner import stream_generator_wrapper
    
    return StreamingResponse(
        stream_generator_wrapper(
            intent=request.query,
            project_id=request.project_id,
            entry_point="debugger"
        ), 
        media_type="application/x-ndjson"
    )
