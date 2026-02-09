from fastapi import APIRouter
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

router = APIRouter()

class EditRequest(BaseModel):
    project_id: str
    query: str

@router.post("/")
async def edit_project(request: EditRequest):
    from apps.api.workflow_runner import stream_generator_wrapper
    
    return StreamingResponse(
        stream_generator_wrapper(
            intent=request.query,
            project_id=request.project_id,
            entry_point="editor"
        ), 
        media_type="application/x-ndjson"
    )
