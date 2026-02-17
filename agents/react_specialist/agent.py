from graph.state import CodebaseState
from utils.llm import get_llm, extract_tokens
from langchain_core.messages import SystemMessage, HumanMessage
from utils.formatter import parse_json_dict
import json
import re
import os

async def run_react_specialist(state: CodebaseState):
    """
    Implements React/Next.js components.
    """
    llm = get_llm()
    files = state.get("files", {})
    user_intent = state.get("userIntent", "")
    
    # Load prompt
    # Load prompt
    current_dir = os.path.dirname(os.path.abspath(__file__))
    prompt_path = os.path.join(current_dir, "prompt.md")
    
    with open(prompt_path, "r", encoding="utf-8") as f:
        prompt = f.read()

    # Build context
    code_context = "\n".join([f"--- FILE: {path} ---\n{data['content']}" for path, data in files.items() if isinstance(path, str)])

    # ELITE: Inject remote URLs for visibility in preview
    fulfilled_images = {
        img.get("path", "image"): img.get("url")
        for img in state.get("images_to_generate", []) if img.get("status") == "fulfilled"
    }
    
    plan_info = state.get("plan", {})
    reasoning = state.get("reasoning", "")
    plan_summary = state.get("plan_summary", "")
    design_tokens = state.get("design_tokens", {})

    messages = [
        SystemMessage(content=prompt),
        HumanMessage(content=f"User Intent: {user_intent}\n\nProject Reasoning: {reasoning}\nTechnical Plan: {plan_summary}\nDesign Tokens: {json.dumps(design_tokens)}\nAvailable Assets: {json.dumps(fulfilled_images)}\n\nCURRENT CODE:\n{code_context}\n\n[LOGIC INJECTION]: You MUST use the remote 'url' for image src attributes. Follow the 3-tier architecture strictly. Use standard React Router (HashRouter) for links and navigation. Output STRICT JSON.")
    ]
    
    from utils.llm import resilient_call
    response = await resilient_call(llm.ainvoke, messages, agent_name="react_specialist")
    content = response.content
    
    patches_applied = 0
    try:
        data = parse_json_dict(content)
        patches = data.get("patches", [])
        for patch in patches:
            # Handle both 'path' and 'patch' keys to match prompt/historical schemas
            path = patch.get("path") or patch.get("patch")
            new_content = patch.get("new_content")
            
            if not path or not isinstance(path, str):
                print(f"[WARN] Skipping invalid patch paths: {path}")
                continue
            
            # Add or update file
            files[path] = {
                "content": new_content,
                "language": "javascript",
                "lastEditedBy": "react_specialist",
                "imports": [],
                "exports": []
            }
            
            # ============================================================
            # OLD CODE (Pre-VFS): Write files to server disk
            # VFS: No server disk write - files sent to client via SSE.
            # ============================================================
            # try:
            #     project_id = state.get("project_id")
            #     if project_id:
            #         full_path = os.path.join("frontend", "p", project_id, path)
            #         os.makedirs(os.path.dirname(full_path), exist_ok=True)
            #         with open(full_path, "w", encoding="utf-8") as f:
            #             f.write(new_content)
            #         print(f"[REACT SPECIALIST] Persisted change to: {path}")
            # except Exception as e:
            #     print(f"[FAIL] React Specialist failed to persist {path}: {e}")
            # ============================================================
            print(f"[REACT SPECIALIST] VFS mode - file stored in state: {path}")
                
            patches_applied += 1
    except Exception as e:
        print(f"[FAIL] React Specialist failed to parse patches: {e}")

    tokens = extract_tokens(response)

    return {
        "files": files,
        "current_step": "react_implementation_complete",
        "total_tokens": tokens,
        "token_usage": {"react_specialist": tokens},
        "model_calls": 1
    }
