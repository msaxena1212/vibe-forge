from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from graph.workflow import create_workflow
from graph.state import CodebaseState
from langchain_core.messages import HumanMessage, AIMessage
import uuid
import traceback
import json
import random
import asyncio
import os
import re

router = APIRouter()

from pydantic import BaseModel

class GenerateRequest(BaseModel):
    query: str
    user_email: str | None = None
    project_id: str | None = None
    mcp_config: dict | None = None

from apps.api.workflow_runner import stream_generator_wrapper

@router.post("/")
async def generate_project(request: GenerateRequest):
    """Main API entry point handling different user intents.
    - Greeting / small talk → chat response
    - GENERATE → plan, generate, link, validate a new project
    - MODIFY → load existing plan, fetch files, re‑plan and optimise
    - EXPLAIN / DEBUG → provide explanations or debugging info
    - Anything else → fallback chat
    """
    query = request.query
    project_id = request.project_id
    # Optimized Greeting Detection (Strict Match for standalone greetings)
    # Only trigger fast path if the user ONLY says "hi", "hello", etc.
    # If they say "hi, I need help", it should go to the LLM.
    query_clean = query.strip().lower()
    # Regex matches: start, (greeting words), optional punctuation/whitespace, end.
    # Matches: hi, hii, hey, heyy, heyaa, hello, hlo, hola, greetings, good morning/evening/day
    greeting_pattern = r"^(hi+|hey+|heya+|hello+|hlo+|greetings|hola|good\s*(morning|evening|afternoon|day))[\s.!]*$"
    
    if re.match(greeting_pattern, query_clean):
        # FAST PATH: Chat only
        active_project_id = project_id or str(uuid.uuid4())
        
        # Load history to maintain context if project_id exists
        from apps.api.deps import get_project_store
        store = get_project_store()

        project_data = await store.get_latest(active_project_id)
        if not project_data:
            await store.save_snapshot(
                user_query=query,
                state={
                    "files": {},
                    "dependencyGraph": {},
                    "plan_summary": "Chat Session",
                    "framework": "react"
                },
                project_id=active_project_id
            )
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
        
        # Save this interaction
        await store.add_chat_message(active_project_id, "user", query)
        await store.add_chat_message(active_project_id, "assistant", reply_content)

        response = {
            "type": "chat",
            "response": reply_content,
            "project_id": active_project_id,
            "suggestions": ["Create an E-commerce Store", "Build a SaaS Dashboard", "Explain ZYNO Genie"]
        }
        async def chat_generator():
            yield json.dumps(response) + "\n"
        return StreamingResponse(chat_generator(), media_type="application/json")

    # task_type will now be decided SEMANTICALLY by the Router agent.
    # We no longer pre-classify here with rigid keywords.
    # Entry point is ROUTER (default)
    return StreamingResponse(
        stream_generator_wrapper(
            intent=query,
            project_id=project_id,
            mcp_config=request.mcp_config,
            user_email=request.user_email,
            entry_point="router"
        ), 
        media_type="application/x-ndjson"
    )
