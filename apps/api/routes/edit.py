from fastapi import APIRouter
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from apps.api.workflow_runner import stream_generator_wrapper

router = APIRouter()

class EditRequest(BaseModel):
    instruction: str
    project_id: str
    files: list[str] = []

@router.post("/")
async def edit_project(request: EditRequest):
    """
    Endpoint for modifying existing projects.
    Directly invokes the 'editor' agent.
    """
    return StreamingResponse(
        stream_generator_wrapper(
            intent=request.instruction,
            project_id=request.project_id,
            entry_point="editor"
        ),
        media_type="application/x-ndjson"
    )
