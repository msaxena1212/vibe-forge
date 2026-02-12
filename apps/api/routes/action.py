from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from agents.router.agent import run_router
from graph.state import CodebaseState
from langchain_core.messages import HumanMessage
import uuid

router = APIRouter()

class ActionRequest(BaseModel):
    query: str
    project_id: str | None = None
    files: list[str] = []

@router.post("/")
async def analyze_action(request: ActionRequest):
    """
    Analyzes user intent and returns the recommended route/endpoint.
    Runs ONLY the Router agent for fast classification.
    Does NOT execute the full workflow.
    """
    try:
        # Create minimal state for router
        current_files = {f: "" for f in request.files}
        
        state = CodebaseState(
            files=current_files,
            userIntent=request.query,
            messages=[HumanMessage(content=request.query)],
            dependencyGraph={},
            framework="react",
            reasoning="",
            design_tokens={},
            plan_summary="",
            copy_data={},
            seo_report={},
            images_to_generate=[],
            diagnostic_report="",
            current_step="start",
            total_tokens=0,
            token_usage={},
            project_id=request.project_id or str(uuid.uuid4()),
            retry_count=0,
            errors=[],
            mcp_config={}
        )

        # Run the router agent directly
        result = await run_router(state)
        
        route = result.get("current_step", "chatter")
        framework = result.get("framework", "react")
        
        # Map route to endpoint
        endpoint_map = {
            "planner": "/api/v1/generate",
            "builder": "/api/v1/generate",
            "scanner": "/api/v1/generate",
            "editor": "/api/v1/edit",
            "debugger": "/api/v1/debug",
            "validator": "/api/v1/validate",
            "chatter": "/api/v1/chat"
        }
        
        suggested_endpoint = endpoint_map.get(route, "/api/v1/chat")
        
        return {
            "intent": route,
            "framework": framework, 
            "suggested_endpoint": suggested_endpoint,
            "confidence": 0.9,
            "payload": {
                "query": request.query,
                "project_id": state["project_id"],
                "files": request.files
            }
        }
        
    except Exception as e:
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))
