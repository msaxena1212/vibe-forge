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
    files = state.get("files", {})
    diagnostic = state.get("diagnostic_report", "")
    user_intent = state.get("userIntent", "")
    attempted_fixes = state.get("attempted_fixes", [])
    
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

    # Build context
    # Build context
    code_context = "\n".join([f"--- FILE: {path} ---\n{data['content']}" for path, data in files.items() if isinstance(path, str)])
    
    # --- RAG: RETRIEVE SIMILAR ERROR PATTERNS ---
    rag_context = ""
    try:
        from utils.vector_store import VectorStore
        vs = VectorStore(collection_name="codebase_index", persist_directory="./.chroma_db")
        if vs.count() > 0:
            # Search for the specific error or intent
            query = f"{user_intent} {diagnostic[:200]}"
            print(f"[Debugger] RAG Searching for: {query[:100]}...")
            results = vs.search(query, n_results=3)
            
            if results:
                rag_context = "\n\n### RELEVANT CODE KNOWLEDGE (RAG):\nThe following snippets from the codebase might be relevant to this error:\n"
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
        response = await resilient_call(llm.ainvoke, messages, agent_name="debugger")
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
        data = parse_json_dict(content)
        patches = data.get("patches", [])
        log(f"Received {len(patches)} potential fixes from LLM.")

        for patch in patches:
            path = patch.get("path")
            new_content = patch.get("new_content")
            
            if not path: continue
            
            # Standardize Path
            path = path.replace("\\", "/").strip("./")
            
            p = "frontend/" if state.get("framework") == "fullstack" else ""
            if p:
                # If it's a backend file, it should already have backend/ prefix from backend_architect
                # If it's a frontend file without prefix, add it
                root_files = [".env", "package.json", ".gitignore", "README.md", "docker-compose.yml", "Dockerfile"]
                if path not in root_files and not path.startswith("backend/") and not path.startswith("frontend/"):
                    path = f"frontend/{path}"
                    
            if path == f"{p}public/index.html": path = f"{p}index.html"
            
            # Duplicate check
            import hashlib
            checksum = hashlib.md5(new_content.encode('utf-8')).hexdigest() if new_content else "DELETE"
            fix_sig = f"{path}:{checksum}"
            
            if fix_sig in attempted_fixes:
                log(f"Skipping duplicate fix: {fix_sig}", "warning")
                continue # Skip this patch
            
            new_attempted_fixes.append(fix_sig)
            
            if new_content == "DELETE_FILE":
                if path in files:
                    del files[path]
                    # ============================================================
                    # OLD CODE (Pre-VFS): Delete file from server disk
                    # VFS: No server disk operations - files managed in browser.
                    # ============================================================
                    # try:
                    #     project_id = state.get("project_id")
                    #     if project_id:
                    #         full_path = os.path.join("frontend", "p", project_id, path)
                    #         if os.path.exists(full_path):
                    #             os.remove(full_path)
                    #             log(f"Deleted forbidden file: {path}")
                    # except Exception: pass
                    # ============================================================
                    log(f"VFS mode - deleted file from state: {path}")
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
                
                # ============================================================
                # OLD CODE (Pre-VFS): Write fixed files to server disk
                # VFS: No server disk write - files sent to client via SSE.
                # ============================================================
                # try:
                #     project_id = state.get("project_id")
                #     if project_id:
                #         full_path = os.path.join("frontend", "p", project_id, path)
                #         os.makedirs(os.path.dirname(full_path), exist_ok=True)
                #         with open(full_path, "w", encoding="utf-8") as f:
                #             f.write(new_content)
                #         log(f"Applied and persisted fix to: {path}")
                # except Exception as e:
                #     log(f"Failed to persist {path}: {e}", "error")
                # ============================================================
                log(f"VFS mode - fix applied in state: {path}")
                
                patches_applied += 1
    except Exception as e:
        log(f"Failed to parse patches: {e}", "error")

    tokens = extract_tokens(response)

    return {
        "files": files,
        "current_step": "debugging_complete" if patches_applied > 0 else "debugging_failed",
        "diagnostic_report": f"Debugger: Applied {patches_applied} patches.",
        "total_tokens": tokens,
        "token_usage": {"debugger": tokens},
        "model_calls": 1,
        "token_usage": {"debugger": tokens},
        "logs": logs,
        "attempted_fixes": new_attempted_fixes
    }
