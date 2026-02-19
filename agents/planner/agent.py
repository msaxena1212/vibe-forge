from langchain_core.messages import SystemMessage, HumanMessage
from utils.llm import get_llm, extract_tokens
from graph.state import CodebaseState

from utils.formatter import parse_json_dict
import json
import re
import os

async def run_planner(state: CodebaseState):
    """
    Break user intent into a technical plan.
    """
    llm = get_llm()
    if not llm:
        return {"messages": ["Error: LLM not configured"]}
        
    user_intent = state.get("userIntent", "")
    
    # Load prompt
    current_dir = os.path.dirname(os.path.abspath(__file__))
    prompt_path = os.path.join(current_dir, "prompt.md")
    
    with open(prompt_path, "r", encoding="utf-8") as f:
        system_prompt = f.read()
        
    history_list = state.get("messages", [])
    history_text = ""
    from langchain_core.messages import BaseMessage
    
    for msg in history_list:
        content_str = ""
        role = "User"
        if isinstance(msg, HumanMessage):
            content_str = msg.content
            if "[TASK_TYPE]" in str(content_str): 
                continue
        elif isinstance(msg, dict):
            role = "User" if msg.get("role") == "user" else "AI"
            content_str = msg.get("content", "")
        else:
            role = "AI"
            content_str = msg.content
        history_text += f"{role}: {content_str}\n"

    # Limit context
    recent_history = "\n".join(history_text.split('\n')[-30:])
    
    existing_files = list(state.get("files", {}).keys())
    existing_context = f"\n\nEXISTING FILES:\n{', '.join(existing_files)}" if existing_files else ""
    
    # --- VECTOR SEARCH INTEGRATION ---
    try:
        from utils.vector_store import code_store
        project_id = state.get("project_id", "")
        if project_id and code_store.active and code_store.count(project_id) > 0:
            results = code_store.search_project(project_id, user_intent, n_results=3)
            if results:
                context_str = "\n\n### RELEVANT ARCHITECTURAL CONTEXT:\n"
                for res in results:
                    source = res['metadata'].get('path', 'Unknown')
                    snippet = res['content'][:1500]
                    context_str += f"File: {source}\nContent:\n{snippet}\n---\n"
                existing_context += context_str
    except Exception as e:
        print(f"[Planner] Vector search failed: {e}")

    framework = state.get("framework", "react")

    messages = [
        SystemMessage(content=system_prompt),
        HumanMessage(content=f"Conversation History:\n{recent_history}\n\nSelected Framework: {framework}\n\nCurrent User Request: {user_intent}{existing_context}")
    ]
    
    from utils.llm import resilient_call
    response = await resilient_call(llm.ainvoke, messages, agent_name="planner")
    tokens = extract_tokens(response)
    
    content = response.content
    plan = parse_json_dict(content)
    
    if not plan:
        print("[ERROR] Planner failed to generate a valid JSON plan.")
        return {
            "current_step": "planning_error",
            "total_tokens": tokens,
            "token_usage": {"planner": tokens}
        }

    reasoning_obj = plan.get("reasoning", {})
    reasoning_text = f"{reasoning_obj.get('brand_tone', '')}\n\n{reasoning_obj.get('architectural_logic', '')}\n\n{reasoning_obj.get('ux_strategy', '')}"
    
    images_to_generate = plan.get("images_to_generate", [])
    assignments = plan.get("assignments", [])
    files = plan.get("files", [])

    # MANDATORY STRUCTURAL ENFORCEMENT
    # REDUCED MONOREPO: Enforce flat structure for instant rendering.
    mandatory_files = {
        "package.json": "Standard project configuration",
        "index.html": "SPA entry point",
        "src/index.js": "Sandpack entry bridge",
        "src/index.jsx": "React mounting logic",
        "src/App.jsx": "Main Router and state shell",
        "src/index.css": "Global Tailwind styles",
        "vite.config.js": "Vite build configuration",
        "tailwind.config.js": "Tailwind configuration",
        "postcss.config.js": "PostCSS configuration"
    }

    # Assign Credentials Agent if needed
    if "supabase" in user_intent.lower() or "auth" in user_intent.lower():
        if not any(a.get("agent") == "credentials_agent" for a in assignments):
            assignments.append({
                "agent": "credentials_agent",
                "task": "Create required API keys and configure .env",
                "priority": "high"
            })

    for path, desc in mandatory_files.items():
        if not any(f.get("path") == path for f in files):
            print(f"[PLANNER SAFETY] Injecting mandatory file: {path}")
            files.append({"path": path, "description": f"Priority: {desc}"})
    
    plan["files"] = files

    return {
        "current_step": "planning_complete", 
        "plan": plan, 
        "reasoning": reasoning_text,
        "plan_summary": plan.get("plan_summary", ""),
        "design_tokens": plan.get("design_tokens", {}),
        "mock_data": plan.get("mock_data", {}),
        "images_to_generate": images_to_generate,
        "assignments": assignments,
        "total_tokens": tokens,
        "token_usage": {"planner": tokens},
        "model_calls": 1
    }
