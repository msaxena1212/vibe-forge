from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from graph.workflow import create_workflow, create_workflow_with_memory  # NEW CODE / ST memory implementation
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
    """
    Generation endpoint for creating new applications.
    
    Safety Guard: Rejects obvious non-generation requests (greetings, questions)
    to prevent resource waste and guide users to the correct endpoint.
    """
    # Safety guard: Check if this is a valid generation request
    is_valid, suggested_endpoint = is_generation_request(request.intent)
    
    if not is_valid:
        error_response = get_rejection_message(request.intent, suggested_endpoint)
        raise HTTPException(status_code=400, detail=error_response)
    
    # Proceed with generation (original logic continues below)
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
        
        # ============================================================
        # NEW CODE / ST memory implementation: Check if project exists
        # ============================================================
        # Only create minimal project for FK constraint, NO full snapshot
        project_data = await store.get_latest(active_project_id)
        if not project_data:
            # Create MINIMAL project record (just for FK)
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
        # ============================================================
        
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
        try:
            print(f"DEBUG: Streaming start for intent: {intent}")
        except UnicodeEncodeError:
            print(f"DEBUG: Streaming start for intent: {intent.encode('ascii', 'replace').decode()}")
        try:
            # ============================================================
            # NEW CODE / ST memory implementation: Use workflow with checkpointing
            # ============================================================
            workflow = await create_workflow_with_memory()
            # ============================================================
            # OLD CODE: Workflow without checkpointing
            # ============================================================
            # workflow = create_workflow()
            # ============================================================

            files = {}
            dependency_graph = {}
            framework = "react"
            messages = []
            total_tokens = 0
            reasoning = ""
            plan_summary = ""
            design_tokens = {}

            # ChromaDB code store for persisting files
            from utils.vector_store import code_store

            # Ensure a project_id exists
            active_project_id = project_id or str(uuid.uuid4())

            from apps.api.deps import get_project_store
            store = get_project_store()

            # ============================================================
            # NEW CODE / ST memory implementation: Create minimal Project record first
            # (Required for chat_message FK constraint)
            # ============================================================
            if not project_id:
                # New conversation - create minimal project record
                await store.save_snapshot(
                    user_intent=intent,
                    state={
                        "files": {},
                        "dependencyGraph": {},
                        "plan_summary": "In Progress",
                        "framework": "react"
                    },
                    project_id=active_project_id
                )
                print(f"[DEBUG] Created new project record: {active_project_id}")
            # ============================================================

            # ============================================================
            # NEW CODE / ST memory implementation: Load previous state from checkpoint
            # ============================================================
            if active_project_id:
                try:
                    # Retrieve previous checkpoint state
                    from utils.db import get_checkpointer
                    checkpointer = await get_checkpointer()

                    config = {
                        "configurable": {
                            "thread_id": active_project_id
                        }
                    }

                    # Get the latest checkpoint for this thread
                    checkpoint_tuple = await checkpointer.aget_tuple(config)

                    if checkpoint_tuple and checkpoint_tuple.checkpoint:
                        # Extract state from checkpoint
                        checkpoint_state = checkpoint_tuple.checkpoint.get("channel_values", {})

                        # Load previous messages from checkpoint (preserve LangChain format)
                        if "messages" in checkpoint_state and checkpoint_state["messages"]:
                            messages = checkpoint_state["messages"][-20:]  # Last 20 messages
                            print(f"[CHECKPOINT] Loaded {len(messages)} messages from checkpoint")

                        # Load other state fields from checkpoint
                        if "files" in checkpoint_state:
                            files = checkpoint_state.get("files", {})
                        if "dependencyGraph" in checkpoint_state:
                            dependency_graph = checkpoint_state.get("dependencyGraph", {})
                        if "framework" in checkpoint_state:
                            framework = checkpoint_state.get("framework", "react")
                        if "design_tokens" in checkpoint_state:
                            design_tokens = checkpoint_state.get("design_tokens", {})
                        if "plan_summary" in checkpoint_state:
                            plan_summary = checkpoint_state.get("plan_summary", "")
                        if "reasoning" in checkpoint_state:
                            reasoning = checkpoint_state.get("reasoning", "")
                        if "total_tokens" in checkpoint_state:
                            total_tokens = checkpoint_state.get("total_tokens", 0)
                    else:
                        print(f"[CHECKPOINT] No checkpoint found for thread_id: {active_project_id}")
                except Exception as ckpt_err:
                    print(f"[CHECKPOINT] Failed to load checkpoint (continuing without memory): {ckpt_err}")
                    traceback.print_exc()
                    # Reset stale checkpointer so next call gets a fresh one
                    try:
                        from utils.db import reset_checkpointer
                        await reset_checkpointer()
                    except Exception:
                        pass
            # ============================================================
            # OLD CODE: Manual state loading from database
            # ============================================================
            # if active_project_id and project_id:
            #     existing_data = await store.get_latest(active_project_id)
            #     if existing_data:
            #         files = existing_data.get("files", {})
            #         dependency_graph = existing_data.get("dependencyGraph", {})
            #         framework = existing_data.get("framework", "react")
            #         total_tokens = existing_data.get("total_tokens", 0)
            #         reasoning = existing_data.get("reasoning", "")
            #         plan_summary = existing_data.get("plan_summary", "")
            #         design_tokens = existing_data.get("design_tokens", {})
            #         history = await store.get_chat_messages(active_project_id)
            #         for msg in history:
            #             if msg.role == "user":
            #                 messages.append(HumanMessage(content=msg.content))
            #             elif msg.role == "assistant":
            #                 messages.append(AIMessage(content=msg.content))
            # ============================================================

            # ============================================================
            # NEW CODE / ST memory implementation: Add current user message
            # ============================================================
            # Append the new user message to the conversation history
            messages.append(HumanMessage(content=intent))
            # ============================================================

            # Intent and history will be passed directly to the Router agent.

            initial_state = CodebaseState(
                files=files,
                dependencyGraph=dependency_graph,
                framework=framework,
                userIntent=intent,
                messages=messages,
                reasoning=reasoning if active_project_id and project_id else "",
                design_tokens=design_tokens if active_project_id and project_id else {},
                plan_summary=plan_summary if active_project_id and project_id else "",
                copy_data={},
                seo_report={},
                images_to_generate=[],
                diagnostic_report="",
                current_step="start",
                total_tokens=total_tokens,
                token_usage={},
                project_id=active_project_id,
                retry_count=0,
                errors=[]
            )

            # ============================================================
            # OLD CODE: Persist early snapshot manually
            # ============================================================
            # from utils.formatter import sanitize_state
            # await store.save_snapshot(intent, sanitize_state(initial_state), project_id=active_project_id)
            # ============================================================

            # ============================================================
            # NEW CODE / ST memory implementation: NO manual save needed
            # Checkpointing happens automatically during workflow execution
            # ============================================================

            # Start workflow streaming
            from graph.router import route_request
            initial_step = route_request(initial_state)
            if initial_step in NODE_NAMES:
                yield json.dumps({"type": "status", "name": initial_step, "content": NODE_NAMES[initial_step], "project_id": active_project_id}) + "\n"

            final_result = initial_state.copy()

            # ============================================================
            # NEW CODE / ST memory implementation: Add thread_id to config
            # ============================================================
            config = {
                "configurable": {
                    "thread_id": active_project_id  # Links checkpoints to project
                },
                "recursion_limit": 100
            }
            # ============================================================
            # OLD CODE: Config without thread_id
            # ============================================================
            # config = {"recursion_limit": 100}
            # ============================================================

            async for event in workflow.astream(initial_state, config=config):
                for node_name, update in event.items():
                    if "reasoning" in update and update["reasoning"]:
                        yield json.dumps({"type": "reasoning", "agent": node_name, "content": update["reasoning"], "project_id": active_project_id}) + "\n"
                    # ... (rest of loop logic) ... 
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
                            # ============================================================
                            # NEW CODE (VFS): Stream individual file updates to client
                            # Client stores these in IndexedDB and mounts in WebContainer.
                            # ============================================================
                            for file_path, file_data in value.items():
                                if isinstance(file_data, dict) and "content" in file_data:
                                    file_content = file_data["content"]
                                    file_agent = file_data.get("lastEditedBy", node_name)
                                    yield json.dumps({
                                        "type": "file",
                                        "path": file_path,
                                        "content": file_content,
                                        "agent": file_agent,
                                        "project_id": active_project_id
                                    }) + "\n"
                                    # Save each file to ChromaDB as it streams
                                    try:
                                        code_store.save_single_file(active_project_id, file_path, file_content, file_agent)
                                    except Exception as cs_err:
                                        print(f"[ChromaDB] Stream save failed for {file_path}: {cs_err}")
                            # ============================================================
                        elif key == "messages":
                            cur = final_result.get("messages", [])
                            cur.extend(value)
                            final_result["messages"] = cur
                        elif key == "retry_count":
                            # Use the value directly (validator already increments from current state)
                            final_result["retry_count"] = value
                        elif key == "logs":
                            for log in value:
                                yield json.dumps({"type": "console", "content": log["content"], "source": log["source"], "project_id": active_project_id}) + "\n"
                        elif key == "diagnostic_report" and value:
                             yield json.dumps({"type": "console", "content": f"DIAGNOSTIC: {value}", "source": "system", "project_id": active_project_id}) + "\n"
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
                    elif node_name == "validator": next_node = "compiler" # After QA, we Compile
                    elif node_name == "compiler":
                        if "errors" in update and update["errors"]:
                            next_node = "debugger"
                        else:
                            next_node = None # End
                            # ============================================================
                            # NEW CODE (VFS): Signal client to start WebContainer compilation
                            # Client receives this and triggers npm install + dev server.
                            # ============================================================
                            yield json.dumps({
                                "type": "compile_signal",
                                "project_id": active_project_id,
                                "content": "All files ready. Start WebContainer compilation."
                            }) + "\n"
                            # ============================================================
                    elif node_name == "editor": next_node = "validator"
                    elif node_name == "debugger": next_node = "linker" # Loop back
                    
                    if next_node and next_node in NODE_NAMES:
                        yield json.dumps({"type": "status", "name": next_node, "content": NODE_NAMES[next_node], "project_id": active_project_id}) + "\n"

            # Final processing
            from utils.formatter import sanitize_state
            sanitized_result = sanitize_state(final_result)

            # ============================================================
            # NEW CODE / ST memory implementation: Retrieve final state from checkpoint
            # ============================================================
            try:
                # Get final checkpoint (automatically saved by LangGraph)
                from utils.db import get_checkpointer
                checkpointer = await get_checkpointer()

                checkpoint_config = {"configurable": {"thread_id": active_project_id}}
                final_checkpoint_tuple = await checkpointer.aget_tuple(checkpoint_config)

                # Use checkpoint data as source of truth
                if final_checkpoint_tuple and final_checkpoint_tuple.checkpoint:
                    checkpoint_state = final_checkpoint_tuple.checkpoint.get("channel_values", {})
                    # Sanitize checkpoint state before merging (contains raw LangChain message objects)
                    sanitized_result.update(sanitize_state(checkpoint_state))
                    print(f"[CHECKPOINT] Final checkpoint retrieved for {active_project_id}")
            except Exception as ckpt_err:
                print(f"[CHECKPOINT] Failed to retrieve final checkpoint (non-fatal): {ckpt_err}")

            # ============================================================
            # NEW CODE / ST memory implementation: Save final state to BOTH checkpoint AND Project table
            # ============================================================
            # Checkpoints: Automatically saved by LangGraph (for conversation memory, crash recovery)
            # Project table: Manually saved here (for UI listing, backward compatibility)
            # Batch-save all final files to ChromaDB (ensures completeness)
            final_files = sanitized_result.get("files", {})
            if final_files:
                try:
                    code_store.save_project_files(active_project_id, final_files)
                    print(f"[ChromaDB] Batch-saved {len(final_files)} files for project {active_project_id}")
                except Exception as cs_err:
                    print(f"[ChromaDB] Batch save failed: {cs_err}")

            new_project_id = await store.save_snapshot(intent, sanitized_result, project_id=active_project_id, skip_chromadb=True)
            print(f"[DEBUG] Saved final snapshot to Project table: {new_project_id}")
            # ============================================================

            # Build assistant response
            last_agent = sanitized_result.get("current_step", "")
            
            if last_agent == "chat_complete" or "chatter" in sanitized_result.get("token_usage", {}):
                # Standardized Chat Response
                latest_chat = ""
                for msg in reversed(sanitized_result.get("messages", [])):
                    if isinstance(msg, dict) and msg.get("role") == "assistant":
                        latest_chat = msg.get("content", "")
                        break
                    elif hasattr(msg, 'type') and msg.type == "ai":
                        latest_chat = msg.content
                        break
                    elif hasattr(msg, 'role') and msg.role == "assistant":
                        latest_chat = msg.content
                        break

                # ============================================================
                # NEW CODE / ST memory implementation: Save chat messages to DB
                # ============================================================
                # Save to chat_message table for UI display when loading history
                try:
                    await store.add_chat_message(new_project_id, "user", intent)
                    await store.add_chat_message(new_project_id, "assistant", latest_chat or "I'm ready to help with your project!")
                except Exception as cm_err:
                    print(f"[CHAT_MESSAGE] Failed to save chat messages: {cm_err}")
                # ============================================================

                chat_payload = {
                    "type": "chat",
                    "response": latest_chat if latest_chat else "I'm ready to help with your project!",
                    "project_id": new_project_id,
                    "suggestions": sanitized_result.get("suggested_actions", [])
                }
                yield json.dumps(chat_payload) + "\n"
            else:
                # Full Project Generation Response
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

                try:
                    await store.add_chat_message(new_project_id, "user", intent)
                    await store.add_chat_message(new_project_id, "assistant", assistant_text)
                except Exception as cm_err:
                    print(f"[CHAT_MESSAGE] Failed to save chat messages: {cm_err}")
                
                sanitized_result["project_id"] = new_project_id
                sanitized_result["assistant_response"] = assistant_text
                # IMPORTANT: Project ID must be top-level for frontend consistency
                yield json.dumps({"type": "result", "data": sanitized_result, "project_id": new_project_id}) + "\n"
        except Exception as e:
            traceback.print_exc()
            yield json.dumps({"type": "error", "content": str(e)}) + "\n"

    return StreamingResponse(stream_generator(), media_type="application/x-ndjson")            



