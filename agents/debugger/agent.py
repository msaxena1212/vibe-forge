from graph.state import CodebaseState
from utils.llm import get_llm, extract_tokens
from langchain_core.messages import SystemMessage, HumanMessage
from utils.formatter import parse_json_dict
import json
import re
import os

async def run_debugger(state: CodebaseState):
    """
    Surgically fixes issues flagged by the Validator using a debugging specialist LLM.
    """
    llm = get_llm()
    files = state.get("files") or {}
    diagnostic = state.get("diagnostic_report") or ""
    user_intent = state.get("userIntent") or ""
    attempted_fixes = state.get("attempted_fixes") or []
    
    # Pre-processing: Check for MISSING_FILE
    missing_file_hint = ""
    if "MISSING_FILE" in diagnostic:
        missing_file_hint = "\nCRITICAL: The build failed because a file is missing. You MUST create the missing file. Do not just edit the importer."
    
    # Load prompt
    # Load prompt
    current_dir = os.path.dirname(os.path.abspath(__file__))
    prompt_path = os.path.join(current_dir, "prompt.md")
    
    with open(prompt_path, "r", encoding="utf-8") as f:
        prompt = f.read()

    # Build context (Optimized: Context Pruning)
    diagnostics_lowered = diagnostic.lower()
    instructions_lowered = (state.get('fix_instructions', '') or '').lower()
    
    # Files that should ALWAYS be included for environmental context
    mandatory_context = ["package.json", "vite.config.js", "tailwind.config.js", "index.html", "src/App.jsx", "src/index.jsx"]
    
    context_parts = []
    for path, data in files.items():
        if not isinstance(path, str): continue
        
        path_lowered = path.lower()
        should_include = False
        
        # 1. Mandatory Files
        if any(m in path_lowered for m in mandatory_context):
            should_include = True
        
        # 2. Files mentioned in Diagnostics (Errors/Logs)
        if path_lowered in diagnostics_lowered or any(part in diagnostics_lowered for part in path_lowered.split('/')):
            should_include = True
            
        # 3. Files mentioned in Fix Instructions
        if path_lowered in instructions_lowered:
            should_include = True
            
        if should_include:
            context_parts.append(f"--- FILE: {path} ---\n{data['content']}")
        else:
            # Skip file but log it for debug (optional)
            pass

    code_context = "\n".join(context_parts)
    print(f"[Debugger] Context Pruning: Sending {len(context_parts)}/{len(files)} files to LLM.")
    
    # --- RAG: RETRIEVE SIMILAR ERROR PATTERNS (Multi-Collection RAG) ---
    rag_context = ""
    try:
        from utils.vector_store import VectorStore
        vs = VectorStore()
        
        # 1. Search for successful Resolutions (Experience)
        print(f"[Debugger] Searching error_resolutions for: {diagnostic[:100]}...")
        res_results = vs.search(diagnostic, n_results=2, collection_name="error_resolutions")
        if res_results:
            rag_context += "\n\n### PAST SUCCESSFUL RESOLUTIONS (Apply similar logic):\n"
            for res in res_results:
                rag_context += f"{res['content']}\n---\n"

        # 2. Existing codebase patterns
        if vs.count(collection_name="codebase_index") > 0:
            query = f"{user_intent} {diagnostic[:200]}"
            print(f"[Debugger] RAG Searching codebase_index for: {query[:100]}...")
            results = vs.search(query, n_results=3, collection_name="codebase_index")
            if results:
                rag_context += "\n\n### RELEVANT CODE KNOWLEDGE (RAG):\n"
                for res in results:
                    source = res['metadata'].get('source', 'Unknown')
                    snippet = res['content'][:1000] 
                    rag_context += f"File: {source}\nContent:\n{snippet}\n---\n"
                print(f"[Debugger] Found {len(results)} relevant RAG snippets.")
    except Exception as e:
        print(f"[Debugger] RAG failed: {e}")
    # --------------------------------------------
    
    messages = [
        SystemMessage(content=prompt),
        HumanMessage(content=f"User Intent: {user_intent}\n\nDIAGNOSTIC REPORT:\n{diagnostic}\n\nFIX INSTRUCTIONS:\n{state.get('fix_instructions', '')}{missing_file_hint}\n\nATTEMPTED FIXES (DO NOT REPEAT):\n{json.dumps(attempted_fixes, indent=2)}\n\nCURRENT CODE:\n{code_context}{rag_context}")
    ]
    
    logs = []
    def log(msg, source="debugger"):
        print(f"[{source.upper()}] {msg}")
        logs.append({"content": msg, "source": source})

    log("Starting debugging session...")
    try:
        from utils.llm import resilient_call
        response = await resilient_call(llm.ainvoke, messages)
        content = response.content
        tokens = extract_tokens(response)
    except Exception as e:
        log(f"LLM call failed: {e}", "error")
        return {
            "files": files,
            "current_step": "debugging_failed",
            "diagnostic_report": f"Debugger: LLM call failed with error: {e}",
            "total_tokens": 0,
            "token_usage": {"debugger": 0},
            "logs": logs,
            "attempted_fixes": attempted_fixes
        }
    
    patches_applied = 0
    new_attempted_fixes = list(attempted_fixes)
    
    try:
        data = parse_json_dict(content) or {}
        patches = data.get("patches") or []
        log(f"Received {len(patches)} potential fixes from LLM.")

        for patch in patches:
            path = patch.get("path")
            new_content = patch.get("new_content")
            
            if not path or path.lower() == "none" or path.lower() == "undefined":
                continue
            
            # Standardize Path
            path = path.replace("\\", "/").strip("/")
            if path.startswith("./"):
                path = path[2:]
            
            # Root-level preservation logic (Sync with Generator)
            root_allowlist = [
                "package.json", "vite.config.js", "tailwind.config.js", "postcss.config.js", 
                "index.html", ".gitignore", "README.md", ".env", "prisma/schema.prisma",
                "public/index.html", "tsconfig.json", "jsconfig.json", "eslint.config.js",
                "server.js", "Dockerfile", "docker-compose.yml"
            ]
            
            is_root_dir = any(path.startswith(d + "/") for d in ["backend", "services", "prisma", "public"])
            is_root_file = path in root_allowlist or path.startswith(".") or path == "gitignore"
            
            if not is_root_dir and not is_root_file and not path.startswith("src/"):
                log(f"[PATH CORRECTION] Moving {path} to src/{path}")
                path = f"src/{path}"

            if path == "public/index.html": path = "index.html"
            
            # Duplicate check
            import hashlib
            checksum = hashlib.md5(new_content.encode('utf-8')).hexdigest() if new_content else "DELETE"
            fix_sig = f"{path}:{checksum}"
            
            if fix_sig in attempted_fixes:
                log(f"Skipping duplicate fix: {fix_sig}", "warning")
                continue # Skip this patch
            
            new_attempted_fixes.append(fix_sig)
            
            if new_content == "DELETE_FILE":
                # CORE FILE IMMUNITY: Never delete foundation files or backend logic
                denylist = ["package.json", "index.html", "vite.config.js", "tailwind.config.js", "postcss.config.js"]
                if path in denylist or path.startswith("backend/") or path.startswith("prisma/") or path.startswith("public/"):
                    log(f"Blocked attempt to delete immune file: {path}", "warning")
                    continue

                if path in files:
                    del files[path]
                    # Attempt disk deletion
                    try:
                        project_id = state.get("project_id")
                        if project_id:
                            full_path = os.path.join("frontend", "p", project_id, path)
                            if os.path.exists(full_path):
                                os.remove(full_path)
                                log(f"Deleted forbidden file: {path}")
                    except Exception: pass
                patches_applied += 1
                continue

            if path and new_content:
                # Truncation check
                if (path.endswith(".html") or path.endswith(".jsx")) and ("</html>" not in new_content.lower() and "export default" not in new_content and "return" not in new_content):
                     # Sophisticated enough check for now
                     pass 

                if path in files:
                    files[path]["content"] = new_content
                    files[path]["lastEditedBy"] = "debugger"
                else:
                    # New file created by debugger?
                    files[path] = {"content": new_content, "language": "javascript", "lastEditedBy": "debugger", "imports": [], "exports": []}
                
                # Update Disk in Project Hub
                try:
                    project_id = state.get("project_id")
                    if project_id:
                        full_path = os.path.join("frontend", "p", project_id, path)
                        os.makedirs(os.path.dirname(full_path), exist_ok=True)
                        with open(full_path, "w", encoding="utf-8") as f:
                            f.write(new_content)
                        log(f"Applied and persisted fix to: {path}")
                except Exception as e:
                    log(f"Failed to persist {path}: {e}", "error")
                
                patches_applied += 1
    except Exception as e:
        log(f"Failed to parse patches: {e}", "error")

    tokens = extract_tokens(response)

    # --- EXPERIENCE LOGGING (Optimization) ---
    if patches_applied > 0:
        try:
            from utils.experience_logger import log_error_resolution
            await log_error_resolution(state, diagnostic, fix_instructions)
        except Exception as e:
            log(f"Resolution logging failed: {e}", "warning")

    return {
        "files": files,
        "current_step": "debugging_complete" if patches_applied > 0 else "debugging_failed",
        "diagnostic_report": f"Debugger: Applied {patches_applied} patches.",
        "total_tokens": tokens or 0,
        "token_usage": {"debugger": tokens or 0},
        "model_calls": 1,
        "logs": logs,
        "attempted_fixes": new_attempted_fixes
    }
