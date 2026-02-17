
import json
import uuid
import traceback
import asyncio
import os
import httpx
from langchain_core.messages import HumanMessage, AIMessage
from graph.workflow import create_workflow, create_workflow_with_memory
from graph.state import CodebaseState
from apps.api.deps import get_project_store
from utils.formatter import sanitize_state
from utils.vector_store import code_store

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

async def stream_generator_wrapper(intent: str, project_id: str | None = None, mcp_config: dict | None = None, user_email: str | None = None, entry_point: str = "router"):
    try:
        print(f"DEBUG: Streaming start for intent: {intent} (Entry: {entry_point})")
    except UnicodeEncodeError:
        print(f"DEBUG: Streaming start for intent: {intent.encode('ascii', 'replace').decode()}")
    
    try:
        active_project_id = project_id or str(uuid.uuid4())
        store = get_project_store()

        # 1. Deduct tokens in Django
        if user_email:
            try:
                async with httpx.AsyncClient() as client:
                    # Use localhost for internal linking if both are local
                    django_url = os.getenv("DJANGO_API_URL", "http://localhost:8001/api/consume-tokens/")
                    token_resp = await client.post(django_url, json={"email": user_email, "amount": 2})
                    if token_resp.status_code != 200:
                        yield json.dumps({"type": "error", "content": f"Token consumption failed: {token_resp.text}"}) + "\n"
                        return
                    print(f"DEBUG: Tokens deducted for {user_email}")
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

        # Load previous state from checkpoint (session memory)
        use_memory = True
        try:
            from utils.db import get_checkpointer
            checkpointer = await get_checkpointer()
            config_retrieve = {"configurable": {"thread_id": active_project_id}}
            checkpoint_tuple = await checkpointer.aget_tuple(config_retrieve)

            if checkpoint_tuple and checkpoint_tuple.checkpoint:
                checkpoint_state = checkpoint_tuple.checkpoint.get("channel_values", {})
                if "messages" in checkpoint_state and checkpoint_state["messages"]:
                    messages = checkpoint_state["messages"][-20:]
                    print(f"[CHECKPOINT] workflow_runner loaded {len(messages)} messages")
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
                print(f"[CHECKPOINT] No checkpoint for {active_project_id}, falling back to DB")
                use_memory = False
        except Exception as ckpt_err:
            print(f"[CHECKPOINT] Checkpoint load failed, falling back to DB: {ckpt_err}")
            use_memory = False

        # Fallback: load from DB if no checkpoint
        if not use_memory:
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

        # Append current user message
        messages.append(HumanMessage(content=intent))

        initial_state = CodebaseState(
            files=files,
            dependencyGraph=dependency_graph,
            framework=framework,
            userIntent=intent,
            messages=messages,
            reasoning=reasoning if files else "",
            design_tokens=design_tokens if files else {},
            plan_summary=plan_summary if files else "",
            copy_data={},
            seo_report={},
            images_to_generate=[],
            diagnostic_report="",
            current_step=entry_point, # Set explicit start
            total_tokens=total_tokens,
            token_usage={},
            project_id=active_project_id,
            retry_count=0,
            errors=[]
        )

        # For edit/debug requests on existing projects, skip ChromaDB re-save (files already there)
        skip_chroma = bool(project_id and files)
        await store.save_snapshot(intent, sanitize_state(initial_state), project_id=active_project_id, skip_chromadb=skip_chroma)

        # Use workflow with memory (checkpointing) — pass entry_point so edit/debug/chat start deterministically
        try:
            workflow = await create_workflow_with_memory(entry_point=entry_point)
        except Exception:
            print("[CHECKPOINT] create_workflow_with_memory failed, falling back to stateless")
            workflow = create_workflow(entry_point=entry_point)

        # If starting at router, we can yield the classification event if we want
        # But since we might be forcing entry, we just start the flow
        yield json.dumps({"type": "status", "name": entry_point, "content": NODE_NAMES.get(entry_point, "Working..."), "project_id": active_project_id}) + "\n"

        final_result = initial_state.copy()
        changed_files = {}  # Track only files that were actually changed during this session
        # Snapshot of pre-edit file contents for change detection
        pre_edit_files = {}
        for p, fd in files.items():
            if isinstance(fd, dict):
                pre_edit_files[p] = fd.get("content", "")
            else:
                pre_edit_files[p] = str(fd)

        config = {"configurable": {"thread_id": active_project_id}, "recursion_limit": 250}
        async for event in workflow.astream(initial_state, config=config):
            for node_name, update in event.items():
                if "reasoning" in update and update["reasoning"]:
                    yield json.dumps({"type": "reasoning", "agent": node_name, "content": update["reasoning"], "project_id": active_project_id}) + "\n"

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
                        # Only stream and save files whose content ACTUALLY differs from pre-edit state
                        for path, file_data in value.items():
                            if isinstance(file_data, dict) and "content" in file_data:
                                file_content = file_data["content"]
                                file_agent = file_data.get("lastEditedBy", node_name)
                                old_content = pre_edit_files.get(path, "")
                                # Skip unchanged files — only stream/save actual edits
                                if file_content == old_content:
                                    continue
                                changed_files[path] = {"content": file_content, "lastEditedBy": file_agent}
                                print(f"[EDIT] File actually changed: {path} (by {file_agent})")
                                yield json.dumps({
                                    "type": "file",
                                    "path": path,
                                    "content": file_content,
                                    "agent": file_agent,
                                    "project_id": active_project_id
                                }) + "\n"
                                # Save ONLY this changed file to ChromaDB
                                try:
                                    code_store.save_single_file(active_project_id, path, file_content, file_agent)
                                except Exception as cs_err:
                                    print(f"[ChromaDB] Stream save failed for {path}: {cs_err}")
                    elif key == "messages":
                        # Overwrite with current list to avoid doubling from incremental updates
                        # Agents like 'chatter' return the full updated list.
                        final_result["messages"] = value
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

        # Finalize — only batch-save CHANGED files to ChromaDB (not entire codebase)
        sanitized_result = sanitize_state(final_result)
        if changed_files:
            try:
                code_store.save_project_files(active_project_id, changed_files)
                print(f"[ChromaDB] Saved {len(changed_files)} changed files for project {active_project_id}")
            except Exception as cs_err:
                print(f"[ChromaDB] Batch save failed: {cs_err}")

        # Emit compile_signal only if files were actually changed (so frontend rebuilds Sandpack preview)
        if changed_files:
            yield json.dumps({
                "type": "compile_signal",
                "project_id": active_project_id,
                "content": "Edit complete. Rebuilding Sandpack preview."
            }) + "\n"

        new_project_id = await store.save_snapshot(intent, sanitized_result, project_id=active_project_id, skip_chromadb=True)
        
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

            # Save chat messages to DB for UI history display
            try:
                await store.add_chat_message(new_project_id, "user", intent)
                await store.add_chat_message(new_project_id, "assistant", latest_chat or "Ready!")
            except Exception as cm_err:
                print(f"[CHAT_MESSAGE] Failed to save chat messages: {cm_err}")

            chat_payload = {
                "type": "chat",
                "response": latest_chat or "Ready!",
                "project_id": new_project_id,
                "suggestions": sanitized_result.get("suggested_actions", [])
            }
            # SAVE TO STORE for history persistence
            await store.add_chat_message(new_project_id, "user", intent)
            await store.add_chat_message(new_project_id, "assistant", chat_payload["response"])
            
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

            # Save chat messages to DB for UI history display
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
