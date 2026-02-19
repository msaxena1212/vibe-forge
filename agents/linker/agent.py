from graph.state import CodebaseState
from utils.llm import get_llm, extract_tokens
from langchain_core.messages import SystemMessage, HumanMessage
from utils.formatter import parse_json_dict
import json
import re
import os

async def run_linker(state: CodebaseState):
    print("\n=== [LINKER STARTING] ===")
    """
    Ensures 100% connectivity and asset pathing hygiene.
    """
    llm = get_llm()
    files = state.get("files", {})
    
    if not files:
        return {"current_step": "linking_skipped"}

    # Load rules
    # Load rules
    current_dir = os.path.dirname(os.path.abspath(__file__))
    rules_path = os.path.join(current_dir, "rules.md")
    
    with open(rules_path, "r", encoding="utf-8") as f:
        rules = f.read()

    # Build context: full paths and content
    content_summary = "\n".join([f"FILE: {p}\n{data['content']}" for p, data in files.items() if isinstance(p, str)])
    
    images_info = json.dumps(state.get("images_to_generate", []), indent=2)
    
    all_filenames = list(files.keys())
    
    messages = [
        SystemMessage(content=rules),
        HumanMessage(content=f"Review the following project structure and assets for linking hygiene.\n\n"
                             f"CRITICAL: You MUST ensure index.html links to EVERY file in the list below.\n"
                             f"ALL GENERATED FILES:\n{all_filenames}\n\n"
                             f"ASSETS TO RENDER:\n{images_info}\n\n"
                             f"FILES CONTENT:\n{content_summary}")
    ]
    
    # We use LLM to audit, but for now we trust the Generator. 
    # High-end linking would involve rewriting imports, but we'll stick to auditing.
    # Parse response
    from utils.llm import resilient_call
    response = await resilient_call(llm.ainvoke, messages, agent_name="linker")
    content = response.content
    patches_applied = 0
    
    try:
        data = parse_json_dict(content)
        patches = data.get("patches", [])
        
        # Linker is now PROACTIVE: It can modify ANY file in the project hub
        project_id = state.get("project_id")
        if not project_id:
             import uuid
             project_id = str(uuid.uuid4())
             state["project_id"] = project_id
             
        project_hub_path = os.path.join("frontend", "p", project_id)

        for patch in patches:
            path = patch.get("path")
            new_content = patch.get("new_content")
            
            if not path or new_content is None: continue

            # Standardize Path
            path = path.replace("\\", "/").strip("./")
            
            # MONOREPO PATHING SAFETY (Parallel to Generator)
            framework = state.get("framework", "react")
            if framework == "fullstack":
                root_files = [".env", "package.json", ".gitignore", "README.md", "docker-compose.yml", "Dockerfile"]
                if path == "public/index.html": path = "index.html"
                
                if path not in root_files and not path.startswith("backend/"):
                    # Only add frontend/ if the project state already has frontend/ files,
                    # otherwise stick to flat hierarchy for Sandpack compatibility.
                    has_frontend_dirs = any(p.startswith("frontend/") for p in files.keys())
                    if has_frontend_dirs and not path.startswith("frontend/"):
                        print(f"[LINKER PATHING] Adding frontend/ prefix to {path}")
                        path = f"frontend/{path}"
            else:
                if path == "public/index.html": path = "index.html"

            if new_content == "DELETE_FILE":
                if path in files:
                    del files[path]
                    # ============================================================
                    # OLD CODE (Pre-VFS): Delete file from server disk
                    # VFS: No server disk operations - files managed in browser.
                    # ============================================================
                    # try:
                    #     local_full_path = os.path.join(project_hub_path, path)
                    #     if os.path.exists(local_full_path):
                    #         os.remove(local_full_path)
                    #         print(f"[LINKER] Deleted forbidden file: {path}")
                    # except Exception: pass
                    # ============================================================
                    print(f"[LINKER] VFS mode - deleted file from state: {path}")
                patches_applied += 1
                continue

            # Truncation check
            if path.endswith(".html") and "</html>" not in new_content.lower():
                print(f"[WARN] Linker truncation detected for {path}! Rejecting patch.")
                continue

            print(f"[LINKER] applying patch to: {path}")
            
            # Update state
            if path in files:
                files[path]["content"] = new_content
                files[path]["lastEditedBy"] = "linker"
            else:
                files[path] = {
                    "content": new_content,
                    "language": "javascript",
                    "imports": [],
                    "exports": [],
                    "lastEditedBy": "linker"
                }

            # ============================================================
            # OLD CODE (Pre-VFS): Write patched files to server disk
            # VFS: No server disk write - files sent to client via SSE.
            # ============================================================
            # try:
            #     local_full_path = os.path.join(project_hub_path, path)
            #     os.makedirs(os.path.dirname(local_full_path), exist_ok=True)
            #     with open(local_full_path, "w", encoding="utf-8") as f:
            #         f.write(new_content)
            #     patches_applied += 1
            # except Exception as e:
            #     print(f"[FAIL] Linker failed to persist {path}: {e}")
            # ============================================================
            patches_applied += 1
            print(f"[LINKER] VFS mode - patch applied in state: {path}")
    except Exception as e:
        print(f"[FAIL] Linker failed to parse patches: {e}")

    tokens = extract_tokens(response)
    
    return {
        "files": files, 
        "current_step": "linking_complete" if patches_applied > 0 else "linking_skipped",
        "diagnostic_report": f"Linker Audit: {patches_applied} patches applied.",
        "total_tokens": tokens,
        "token_usage": {"linker": tokens},
        "model_calls": 1
    }
