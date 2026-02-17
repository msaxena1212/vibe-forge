from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from graph.workflow import create_workflow, create_workflow_with_memory
from graph.state import CodebaseState
from langchain_core.messages import HumanMessage, AIMessage
from apps.api.utils.safety_guard import is_generation_request, get_rejection_message
import uuid
import traceback
import json
import random
import asyncio
import os
import re

router = APIRouter()

NODE_NAMES = {
    "router": "🧭 Router: Analyzing user intent...",
    "planner": "🛸 Architect: Designing the blueprint...",
    "assigner": "📋 Assigner: Delegating specialized tasks...",
    "seeker": "🔍 Seeker: Conducting industry research...",
    "copywriter": "✒️ Copywriter: Crafting high-conversion copy...",
    "fetch_images": "🌐 Asset Scout: Sourcing visual media...",
    "image_generator": "🖼️ Artist: Fulfilling thematic assets...",
    "generator": "💻 Developer: Implementing components...",
    "backend_architect": "⚙️ Backend: Designing data architecture...",
    "react_specialist": "⚛️ React: Building advanced components...",
    "linker": "🔗 Linker: Optimizing dependency graph...",
    "ui_specialist": "💎 UI Pro: Adding premium design polish...",
    "seo_specialist": "🚀 SEO: Auditing performance & visibility...",
    "validator": "🛡️ QA: Running diagnostic scan...",
    "compiler": "⚙️ Compiler: Installing & Building Project...",
    "editor": "🔧 Fixer: Refining code for perfection...",
    "debugger": "🩹 Debugger: Surgically repairing errors...",
    "chatter": "💬 Liaison: Conversing with user..."
}

from pydantic import BaseModel

class GenerateRequest(BaseModel):
    intent: str
    project_id: str | None = None
    framework: str = "react"

@router.post("/")
async def generate_project(request: GenerateRequest):
    is_valid, suggested_endpoint = is_generation_request(request.intent)
    if not is_valid:
        error_response = get_rejection_message(request.intent, suggested_endpoint)
        raise HTTPException(status_code=400, detail=error_response)
    
    intent = request.intent
    project_id = request.project_id
    intent_clean = intent.strip().lower()
    greeting_pattern = r"^(hi+|hey+|hello+|hlo+|greetings|hola|good\s*(morning|evening|afternoon|day))[\s.!]*$"
    
    if re.match(greeting_pattern, intent_clean):
        active_project_id = project_id or str(uuid.uuid4())
        from apps.api.deps import get_project_store
        store = get_project_store()
        project_data = await store.get_latest(active_project_id)
        if not project_data:
            await store.save_snapshot(user_intent=intent, state={"files": {}, "dependencyGraph": {}, "plan_summary": "Chat Session", "framework": "react"}, project_id=active_project_id)
            history = []
        else:
            history = await store.get_chat_messages(active_project_id)
        
        friendly_messages = [
            "Hey there! Ready to build something amazing with ZYNO Genie?",
            "Hello! I'm ZYNO Genie. How can I assist you with your full-stack project today?",
            "Hi! Let’s turn your vibe into a working app.",
            "Greetings! What high-end module are we building today?",
            "Good day! Tell me about your app idea."
        ]
        reply_content = random.choice(friendly_messages)
        await store.add_chat_message(active_project_id, "user", intent)
        await store.add_chat_message(active_project_id, "assistant", reply_content)

        response = {"type": "chat", "response": reply_content, "project_id": active_project_id, "suggestions": ["Create an E-commerce Store", "Build a SaaS Dashboard", "Explain ZYNO Genie"]}
        async def chat_generator():
            yield json.dumps(response) + "\n"
        return StreamingResponse(chat_generator(), media_type="application/json", headers={"X-Accel-Buffering": "no", "Cache-Control": "no-cache", "Connection": "keep-alive"})

    from apps.api.workflow_runner import stream_generator_wrapper
    return StreamingResponse(
        stream_generator_wrapper(
            intent=intent,
            project_id=project_id,
            entry_point="router"
        ),
        media_type="application/x-ndjson",
        headers={
            "X-Accel-Buffering": "no",
            "Cache-Control": "no-cache",
            "Connection": "keep-alive"
        }
    )
