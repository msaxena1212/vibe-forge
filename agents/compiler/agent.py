import os
import re
import json
from graph.state import CodebaseState

# ============================================================
# OLD CODE (Pre-VFS): Server-side compilation with subprocess
# The entire original compiler ran npm install/build/dev/test
# on the server via subprocess. Now compilation happens
# client-side in WebContainers.
# ============================================================
# import subprocess
# import asyncio
# from langchain_core.messages import SystemMessage, HumanMessage
# ============================================================

async def run_compiler(state: CodebaseState):
    """
    VFS MODE: Auto-fix code quality issues in state["files"], then signal
    client to compile via WebContainers. No server-side npm execution.

    The original compiler ran 4 phases on the server:
      Phase 1: npm install
      Phase 2: npm run build
      Phase 3: npm run dev (10s timeout)
      Phase 4: npm test

    Now all npm operations happen in the browser WebContainer.
    This agent only performs code-level auto-fixes on state["files"].
    """
    logs = []
    def log(msg, source="compiler"):
        print(f"[{source.upper()}] {msg}")
        logs.append({"content": msg, "source": source})

    log("=== [COMPILER STARTING - VFS MODE] ===")

    project_id = state.get("project_id")
    if not project_id:
        log("No project_id found.", "error")
        return {"current_step": "compilation_skipped", "errors": ["No project_id found."], "logs": logs}

    files = state.get("files", {})
    files_modified = False

    # ============================================================
    # VFS AUTO-FIX: Operate on state["files"] instead of disk
    # These are the same fixes as the original compiler, but
    # applied to in-memory state rather than filesystem paths.
    # ============================================================

    # 1. Ensure App.jsx has "import React"
    if "src/App.jsx" in files:
        content = files["src/App.jsx"].get("content", "")
        if content and "import React" not in content:
            log("Auto-Fix: Injecting 'import React' into src/App.jsx", "system")
            files["src/App.jsx"]["content"] = "import React from 'react';\n" + content
            files["src/App.jsx"]["lastEditedBy"] = "compiler_autofix"
            files_modified = True

    # 2. Path Hygiene: Ensure index.html uses RELATIVE ./src/index.jsx
    if "index.html" in files:
        content = files["index.html"].get("content", "")
        if 'src="/src/index.jsx"' in content or 'src="src/index.jsx"' in content:
            log("Auto-Fix: Normalizing index.html script tag to relative path...", "system")
            new_content = re.sub(r'src="/src/index\.jsx"', 'src="./src/index.jsx"', content)
            new_content = re.sub(r'src="src/index\.jsx"', 'src="./src/index.jsx"', new_content)
            files["index.html"]["content"] = new_content
            files["index.html"]["lastEditedBy"] = "compiler_autofix"
            files_modified = True

    # 3. Vitest Hygiene: Ensure vite.config.js has test globals
    if "vite.config.js" in files:
        content = files["vite.config.js"].get("content", "")
        if "test:" not in content and "vitest" in content.lower():
            log("Auto-Fix: Injecting Vitest config into vite.config.js...", "system")
            if "export default defineConfig({" in content:
                insertion = "\n  test: {\n    globals: true,\n    environment: 'jsdom',\n  },"
                last_brace = content.rfind("})")
                if last_brace != -1:
                    new_content = content[:last_brace] + insertion + content[last_brace:]
                    files["vite.config.js"]["content"] = new_content
                    files["vite.config.js"]["lastEditedBy"] = "compiler_autofix"
                    files_modified = True

    # 4. Ensure mandatory files exist in state
    mandatory = ["package.json", "index.html", "src/index.jsx", "src/App.jsx", "src/index.css", "vite.config.js"]
    for rel_path in mandatory:
        if rel_path not in files:
            log(f"Warning: Mandatory file '{rel_path}' missing from state", "warning")

    # 5. ESM Safety: Ensure config files use export default (not module.exports)
    config_files = ["vite.config.js", "tailwind.config.js", "postcss.config.js"]
    for cfg_path in config_files:
        if cfg_path in files:
            content = files[cfg_path].get("content", "")
            if "module.exports" in content:
                log(f"Auto-Fix: Converting CommonJS to ESM for {cfg_path}", "system")
                new_content = content.replace("module.exports =", "export default")
                new_content = new_content.replace("module.exports=", "export default")
                files[cfg_path]["content"] = new_content
                files[cfg_path]["lastEditedBy"] = "compiler_autofix"
                files_modified = True

    # 6. Check package.json exists in state
    if "package.json" not in files:
        log("No package.json found in state. Compilation signal will still be sent to client.", "warning")

    if files_modified:
        log("Auto-fixes applied to state. Signaling client for WebContainer compilation.", "system")
    else:
        log("No auto-fixes needed. Signaling client for WebContainer compilation.", "system")

    # ============================================================
    # VFS: Return compile_phase: "complete" immediately.
    # The actual npm install/build/dev happens in the browser
    # WebContainer. The client will handle build errors.
    # ============================================================
    return {
        "files": files if files_modified else state.get("files", {}),
        "current_step": "compilation_complete",
        "compile_phase": "complete",
        "diagnostic_report": "VFS mode: Auto-fixes applied. Compilation delegated to client WebContainer.",
        "logs": logs
    }


# ============================================================
# OLD CODE (Pre-VFS): Full server-side compilation below
# Preserved for reference and potential fallback.
# ============================================================
#
# async def run_compiler_legacy(state: CodebaseState):
#     """Original server-side compiler with 4-phase npm pipeline."""
#     import subprocess
#     import asyncio
#
#     logs = []
#     def log(msg, source="compiler"):
#         print(f"[{source.upper()}] {msg}")
#         logs.append({"content": msg, "source": source})
#
#     log("=== [COMPILER STARTING] ===")
#
#     project_id = state.get("project_id")
#     if not project_id:
#         log("No project_id found for compilation.", "error")
#         return {"current_step": "compilation_skipped", "errors": ["No project_id found."], "logs": logs}
#
#     base_path = os.path.abspath(f"frontend/p/{project_id}")
#     if not os.path.exists(base_path):
#         log(f"Project directory not found: {base_path}", "error")
#         return {"current_step": "compilation_failed", "errors": [f"Directory not found: {base_path}"], "logs": logs}
#
#     async def run_command_safe(cmd, cwd):
#         def _run():
#             try:
#                 result = subprocess.run(cmd, shell=True, cwd=cwd, capture_output=True, text=True, encoding='utf-8', errors='replace')
#                 return result.stdout, result.stderr, result.returncode
#             except Exception as e:
#                 return "", str(e), 1
#         log(f"Executing: {cmd} in {cwd}")
#         return await asyncio.to_thread(_run)
#
#     # --- PHASE 1: INSTALL ---
#     # if compile_phase == "install":
#     #     stdout, stderr, code = await run_command_safe("npm install --no-audit --no-fund", project_path)
#     #     ...
#
#     # --- PHASE 2: BUILD ---
#     # if compile_phase == "build":
#     #     stdout, stderr, code = await run_command_safe("npm run build", project_path)
#     #     ...
#
#     # --- PHASE 3: DEV CHECK ---
#     # if compile_phase == "dev_check":
#     #     process = subprocess.Popen("npm run dev", ...)
#     #     ...
#
#     # --- PHASE 4: TEST ---
#     # if compile_phase == "test":
#     #     stdout, stderr, code = await run_command_safe("npm test", project_path)
#     #     ...
#
#     pass
# ============================================================
