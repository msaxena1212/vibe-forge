from fastapi import APIRouter
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from apps.api.workflow_runner import stream_generator_wrapper

router = APIRouter()

class ChatRequest(BaseModel):
    query: str
    project_id: str | None = None

@router.post("/")
async def chat_interaction(request: ChatRequest):
    """
    Direct chat interaction endpoint.
    Bypasses the Router and goes straight to Chatter agent.
    For: greetings, questions, explanations.
    """
    return StreamingResponse(
        stream_generator_wrapper(
            intent=request.query,
            project_id=request.project_id,
            entry_point="chatter"
        ),
        media_type="application/x-ndjson"
    )
