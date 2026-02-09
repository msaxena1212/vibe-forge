from fastapi import APIRouter
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
import json
import uuid
# from .generate import run_generation_workflow_stream

router = APIRouter()

class ChatRequest(BaseModel):
    query: str
    project_id: str | None = None

@router.post("/")
async def chat_interaction(request: ChatRequest):
    """
    Direct chat interaction.
    """
    # We can reuse the existing stream logic but force the entry key or intent
    # But since we want to be explicit, let's look at how invoke_workflow works
    
    # For now, we'll forward to the generation logic but with a specific intent flag or just let the router handle it
    # BUT the plan was to have specific entry points.
    
    from apps.api.workflow_runner import stream_generator_wrapper
    
    return StreamingResponse(
        stream_generator_wrapper(
            intent=request.query,
            project_id=request.project_id,
            entry_point="chatter"
        ), 
        media_type="application/x-ndjson"
    )
