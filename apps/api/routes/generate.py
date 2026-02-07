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
    "chatter": "💬 Liaison: Conversing with user...",
    "deployer": "🚀 Deployer: Provisioning services & Deploying code..."
}

from pydantic import BaseModel

class GenerateRequest(BaseModel):
    intent: str
    user_email: str | None = None
    project_id: str | None = None
    mcp_config: dict | None = None

@router.post("/chat")
async def chat_alias(request: dict):
    """Refactored non-streaming endpoint for legacy frontend compatibility."""
    intent = request.get("message") or request.get("intent", "high-end")
    project_id = request.get("history_id") or request.get("project_id")
    
    # Run the full workflow synchronously (await final result)
    # We pass None for mcp_config if not present to avoid Pydantic issues
    final_state = await run_generation_workflow(intent, project_id, request.get("mcp_config"))
    
    # Format into the specific JSON schema the legacy frontend expects
    # Specifically: data.files as an ARRAY of objects
    files_dict = final_state.get("files", {})
    files_array = [{"path": p, "content": f.get("content", "")} for p, f in files_dict.items()]
    
    response = {
        "files": files_array,
        "message": final_state.get("assistant_response") or "Generation complete!",
        "history_id": final_state.get("project_id"),
        "conversation_id": final_state.get("project_id"),
        "project_id": final_state.get("project_id"),
        "status": "success"
    }
    
    return response

async def run_generation_workflow(intent: str, project_id: str | None = None, mcp_config: dict | None = None):
    """Core logic to run the LangGraph workflow and return the final state."""
    from graph.workflow import create_workflow
    from graph.state import CodebaseState
    from apps.api.deps import get_project_store
    from langchain_core.messages import HumanMessage, AIMessage
    import uuid

    workflow = create_workflow()
    active_project_id = project_id or str(uuid.uuid4())
    store = get_project_store()

    files = {}
    dependency_graph = {}
    framework = "react"
    messages = []
    total_tokens = 0
    reasoning = ""
    plan_summary = ""
    design_tokens = {}

    existing_data = await store.get_latest(active_project_id)
    if existing_data:
        files = existing_data.get("files", {})
        dependency_graph = existing_data.get("dependencyGraph", {})
        framework = existing_data.get("framework", "react")
        total_tokens = existing_data.get("total_tokens", 0)
        reasoning = existing_data.get("reasoning", "")
        plan_summary = existing_data.get("plan_summary", "")
        design_tokens = existing_data.get("design_tokens", {})
        history = await store.get_chat_messages(active_project_id)
        for msg in history:
            if msg.role == "user":
                messages.append(HumanMessage(content=msg.content))
            elif msg.role == "assistant":
                messages.append(AIMessage(content=msg.content))

    initial_state = CodebaseState(
        files=files,
        dependencyGraph=dependency_graph,
        framework=framework,
        userIntent=intent,
        messages=messages,
        reasoning=reasoning if existing_data else "",
        design_tokens=design_tokens if existing_data else {},
        plan_summary=plan_summary if existing_data else "",
        copy_data={},
        seo_report={},
        images_to_generate=[],
        diagnostic_report="",
        current_step="start",
        total_tokens=total_tokens,
        token_usage={},
        project_id=active_project_id,
        retry_count=0,
        errors=[],
        mcp_config=mcp_config
    )

    final_result = initial_state.copy()
    async for event in workflow.astream(initial_state, config={"recursion_limit": 250}):
        for node_name, update in event.items():
            for key, value in update.items():
                if key == "total_tokens":
                    final_result["total_tokens"] = final_result.get("total_tokens", 0) + value
                elif key == "model_calls":
                    final_result["model_calls"] = final_result.get("model_calls", 0) + value
                elif key == "token_usage":
                    current = final_result.get("token_usage", {})
                    for ag, cnt in value.items():
                        current[ag] = current.get(ag, 0) + cnt
                    final_result["token_usage"] = current
                elif key == "files":
                    cur = final_result.get("files", {})
                    cur.update(value)
                    final_result["files"] = cur
                elif key == "messages":
                    cur = final_result.get("messages", [])
                    cur.extend(value)
                    final_result["messages"] = cur
                else:
                    final_result[key] = value

    # Save and finalize
    from utils.formatter import sanitize_state
    sanitized_result = sanitize_state(final_result)
    await store.save_snapshot(intent, sanitized_result, project_id=active_project_id)
    
    # Build a response string for compatibility
    reasoning = sanitized_result.get("reasoning", "")
    summary = sanitized_result.get("plan_summary", "Project updated.")
    assistant_text = f"## 🧠 Architect Reasoning\n{reasoning}\n\n## 📋 Technical Plan\n{summary}"
    final_result["assistant_response"] = assistant_text
    
    return final_result

@router.post("/")
async def generate_project(request: GenerateRequest):
    """Main API entry point handling different user intents.
    - Greeting / small talk → chat response
    - GENERATE → plan, generate, link, validate a new project
    - MODIFY → load existing plan, fetch files, re‑plan and optimise
    - EXPLAIN / DEBUG → provide explanations or debugging info
    - Anything else → fallback chat
    """
    intent = request.intent
    project_id = request.project_id
    # Optimized Greeting Detection (Strict Match for standalone greetings)
    # Only trigger fast path if the user ONLY says "hi", "hello", etc.
    # If they say "hi, I need help", it should go to the LLM.
    intent_clean = intent.strip().lower()
    # Regex matches: start, (greeting words), optional punctuation/whitespace, end.
    greeting_pattern = r"^(hi+|hey+|hello+|hlo+|greetings|hola|good\s*(morning|evening|afternoon|day))[\s.!]*$"
    
    if re.match(greeting_pattern, intent_clean):
        # FAST PATH: Chat only
        active_project_id = project_id or str(uuid.uuid4())
        
        # Load history to maintain context if project_id exists
        from apps.api.deps import get_project_store
        store = get_project_store()
        
        # Check if project exists, create if not (to satisfy FK for chat messages)
        project_data = await store.get_latest(active_project_id)
        if not project_data:
            # Create a minimal project record
            await store.save_snapshot(
                user_intent=intent,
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
        await store.add_chat_message(active_project_id, "user", intent)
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

    async def stream_generator():
        from graph.workflow import create_workflow
        from graph.state import CodebaseState
        from apps.api.deps import get_project_store
        from langchain_core.messages import HumanMessage, AIMessage
        from utils.formatter import sanitize_state
        from graph.router import route_request
        import httpx

        try:
            print(f"DEBUG: Streaming start for intent: {intent}")
        except UnicodeEncodeError:
            print(f"DEBUG: Streaming start for intent: {intent.encode('ascii', 'replace').decode()}")
        
        try:
            workflow = create_workflow()
            active_project_id = project_id or str(uuid.uuid4())
            store = get_project_store()

            # 1. Deduct tokens in Django
            if request.user_email:
                try:
                    async with httpx.AsyncClient() as client:
                        # Use localhost for internal linking if both are local
                        django_url = os.getenv("DJANGO_API_URL", "http://localhost:8001/api/consume-tokens/")
                        token_resp = await client.post(django_url, json={"email": request.user_email, "amount": 2})
                        if token_resp.status_code != 200:
                            yield json.dumps({"type": "error", "content": f"Token consumption failed: {token_resp.text}"}) + "\n"
                            return
                        print(f"DEBUG: Tokens deducted for {request.user_email}")
                except Exception as te:
                    print(f"ERROR: Failed to connect to Django for token consumption: {te}")
                    yield json.dumps({"type": "error", "content": "Authentication/Credit service unreachable."}) + "\n"
                    return

            files = {}
            dependency_graph = {}
            framework = "react"
            messages = []
            total_tokens = 0
            reasoning = ""
            plan_summary = ""
            design_tokens = {}

            existing_data = await store.get_latest(active_project_id)
            if existing_data:
                files = existing_data.get("files", {})
                # ... (rest of loading logic remains same)
                dependency_graph = existing_data.get("dependencyGraph", {})
                framework = existing_data.get("framework", "react")
                total_tokens = existing_data.get("total_tokens", 0)
                reasoning = existing_data.get("reasoning", "")
                plan_summary = existing_data.get("plan_summary", "")
                design_tokens = existing_data.get("design_tokens", {})
                history = await store.get_chat_messages(active_project_id)
                for msg in history:
                    if msg.role == "user":
                        messages.append(HumanMessage(content=msg.content))
                    elif msg.role == "assistant":
                        messages.append(AIMessage(content=msg.content))

            initial_state = CodebaseState(
                files=files,
                dependencyGraph=dependency_graph,
                framework=framework,
                userIntent=intent,
                messages=messages,
                reasoning=reasoning if existing_data else "",
                design_tokens=design_tokens if existing_data else {},
                plan_summary=plan_summary if existing_data else "",
                copy_data={},
                seo_report={},
                images_to_generate=[],
                diagnostic_report="",
                current_step="start",
                total_tokens=total_tokens,
                token_usage={},
                project_id=active_project_id,
                retry_count=0,
                errors=[],
                mcp_config=request.mcp_config
            )

            await store.save_snapshot(intent, sanitize_state(initial_state), project_id=active_project_id)

            initial_step = route_request(initial_state)
            if initial_step in NODE_NAMES:
                yield json.dumps({"type": "status", "name": initial_step, "content": NODE_NAMES[initial_step], "project_id": active_project_id}) + "\n"

            final_result = initial_state.copy()
            async for event in workflow.astream(initial_state, config={"recursion_limit": 250}):
                for node_name, update in event.items():
                    if "reasoning" in update and update["reasoning"]:
                        yield json.dumps({"type": "reasoning", "agent": node_name, "content": update["reasoning"], "project_id": active_project_id}) + "\n"
                    
                    if "files" in update and update["files"]:
                        # Yield file updates for real-time code updates
                        for path, file_data in update["files"].items():
                            yield json.dumps({"type": "file_update", "path": path, "content": file_data.get("content", ""), "project_id": active_project_id}) + "\n"

                    for key, value in update.items():
                        if key == "total_tokens":
                            final_result["total_tokens"] = final_result.get("total_tokens", 0) + value
                        elif key == "model_calls":
                            final_result["model_calls"] = final_result.get("model_calls", 0) + value
                        elif key == "token_usage":
                            current = final_result.get("token_usage", {})
                            for ag, cnt in value.items():
                                current[ag] = current.get(ag, 0) + cnt
                            final_result["token_usage"] = current
                        elif key == "files":
                            cur = final_result.get("files", {})
                            cur.update(value)
                            final_result["files"] = cur
                        elif key == "messages":
                            cur = final_result.get("messages", [])
                            cur.extend(value)
                            final_result["messages"] = cur
                        elif key == "logs":
                            for log in value:
                                yield json.dumps({"type": "console", "content": log["content"], "source": log["source"], "project_id": active_project_id}) + "\n"
                        elif key == "project_description":
                             yield json.dumps({"type": "description", "content": value, "project_id": active_project_id}) + "\n"
                             final_result[key] = value
                        else:
                            final_result[key] = value

                    # Predict next status
                    next_node = None
                    if node_name == "planner": next_node = "copywriter"
                    elif node_name == "copywriter": next_node = "image_generator"
                    elif node_name == "image_generator": next_node = "generator"
                    elif node_name == "generator": next_node = "linker"
                    elif node_name == "linker": next_node = "seo_specialist"
                    elif node_name == "seo_specialist": next_node = "validator"
                    elif node_name == "validator": next_node = "compiler"
                    elif node_name == "compiler": 
                        if "errors" in update and update["errors"]: next_node = "debugger"
                        else: next_node = "deployer"
                    elif node_name == "deployer": next_node = None
                    elif node_name == "editor": next_node = "validator"
                    elif node_name == "debugger": next_node = "linker" # Loop back
                    
                    if next_node and next_node in NODE_NAMES:
                        yield json.dumps({"type": "status", "name": next_node, "content": NODE_NAMES[next_node], "project_id": active_project_id}) + "\n"

            # Finalize
            sanitized_result = sanitize_state(final_result)
            new_project_id = await store.save_snapshot(intent, sanitized_result, project_id=active_project_id)
            
            # Reponse building as before
            last_agent = sanitized_result.get("current_step", "")
            if last_agent == "chat_complete" or "chatter" in sanitized_result.get("token_usage", {}):
                latest_chat = ""
                for msg in reversed(sanitized_result.get("messages", [])):
                    if isinstance(msg, dict) and msg.get("role") == "assistant":
                        latest_chat = msg.get("content")
                        break
                    elif hasattr(msg, 'role') and msg.role == "assistant": # Langchain message object
                        latest_chat = msg.content
                        break
                chat_payload = {
                    "type": "chat",
                    "response": latest_chat or "Ready!",
                    "project_id": new_project_id,
                    "suggestions": sanitized_result.get("suggested_actions", [])
                }
                yield json.dumps(chat_payload) + "\n"
            else:
                reasoning = sanitized_result.get("reasoning", "")
                plan_summary = sanitized_result.get("plan_summary", "Enhancing the project.")
                assistant_text = f"## 🧠 Architect Reasoning\n{reasoning}\n\n## 📋 Technical Plan\n{plan_summary}\n\n"
                seo = sanitized_result.get("seo_report", {})
                if seo:
                    assistant_text += f"## 🚀 Performance & SEO\n- **SEO Score**: {seo.get('audit_report', {}).get('seo_score', 'N/A')}\n- **Accessibility**: {seo.get('audit_report', {}).get('a11y_score', 'N/A')}\n\n"
                usage = sanitized_result.get("token_usage", {})
                if usage:
                    rows = "\n".join([f"| {ag.capitalize()} | {cnt} |" for ag, cnt in usage.items()])
                    total = sanitized_result.get('total_tokens', 0)
                    calls = sanitized_result.get('model_calls', 0)
                    avg = round(total / calls, 2) if calls > 0 else 0
                    
                    assistant_text += f"## 📊 Analysis Metrics\n| Metric | Value |\n| :--- | :--- |\n| **Gemini Hits** | `{calls}` |\n| **Avg Tokens/Hit** | `{avg}` |\n| **Total Cost (Est)** | `${round(total * 0.00000015, 6)}` |\n\n"
                    assistant_text += f"### Granular Usage\n| Agent | Tokens |\n| :--- | :--- |\n{rows}\n| **Total** | **{total}** |\n\n"
                assistant_text += "I've updated your workspace. View the files and preview to see the results."
                
                await store.add_chat_message(new_project_id, "user", intent)
                await store.add_chat_message(new_project_id, "assistant", assistant_text)
                
                sanitized_result["project_id"] = new_project_id
                sanitized_result["assistant_response"] = assistant_text
                # IMPORTANT: Project ID must be top-level for frontend consistency
                yield json.dumps({"type": "result", "data": sanitized_result, "project_id": new_project_id}) + "\n"
        except Exception as e:
            traceback.print_exc()
            yield json.dumps({"type": "error", "content": str(e)}) + "\n"

    return StreamingResponse(stream_generator(), media_type="application/x-ndjson")
