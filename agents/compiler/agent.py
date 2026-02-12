import os
import re
import json
from graph.state import CodebaseState

async def run_compiler(state: CodebaseState):
    """
    VFS MODE: Auto-fix code quality issues in state["files"], then signal
    client to compile via WebContainers. No server-side npm execution.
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

    # 4. ESM Safety: Ensure config files use export default (not module.exports)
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

    # 5. Pre-flight checks & Dependency Enforcement
    for path, data in files.items():
        if not isinstance(path, str) or not path: continue
        content = data.get("content", "")
        
        # JSX Tag Check
        if path.endswith(".jsx"):
            for tag in ["header", "footer", "main", "nav"]:
                opened = len(re.findall(rf"<{tag}\b", content))
                closed = len(re.findall(rf"</{tag}>", content))
                if opened != closed:
                    log(f"Pre-flight Fail: Unclosed <{tag}> in {path}", "error")
                    return {
                        "files": files,
                        "current_step": "build_error",
                        "diagnostic_report": f"JSX Syntax Error: Unclosed <{tag}> tag in {path}. Build will fail.",
                        "logs": logs
                    }
        
        # Dependency Check
        if path.endswith("package.json"):
            # Check for dotenv in fullstack
            if path == "package.json" and state.get("framework") == "fullstack":
                if "dotenv" not in content:
                    log("Pre-flight Fail: 'dotenv' missing from root package.json", "error")
                    return {
                        "files": files,
                        "current_step": "build_error",
                        "diagnostic_report": "Dependency Error: 'dotenv' is missing from package.json.",
                        "logs": logs
                    }
            
            # 8. Dependency Version Enforcer
            try:
                pkg = json.loads(content)
                deps = pkg.get("dependencies", {})
                dev_deps = pkg.get("devDependencies", {})
                modified = False
                
                STABLE_VERSIONS = {
                    "lucide-react": "^0.400.0",
                    "framer-motion": "^11.0.0",
                    "react-router-dom": "^6.22.0",
                    "react": "^18.2.0",
                    "react-dom": "^18.2.0"
                }
                
                for dep, version in STABLE_VERSIONS.items():
                    if dep in deps and deps[dep] != version:
                        log(f"Enforcer: Fixed {dep} version in {path}: {deps[dep]} -> {version}", "system")
                        deps[dep] = version
                        modified = True
                    if dep in dev_deps and dev_deps[dep] != version:
                        log(f"Enforcer: Fixed {dep} dev version in {path}: {dev_deps[dep]} -> {version}", "system")
                        dev_deps[dep] = version
                        modified = True
                        
                if modified:
                    pkg["dependencies"] = deps
                    pkg["devDependencies"] = dev_deps
                    files[path]["content"] = json.dumps(pkg, indent=2)
                    files[path]["lastEditedBy"] = "compiler_dependency_enforcer"
                    files_modified = True
            except Exception as e:
                log(f"Warning: Failed to parse {path}: {e}", "warning")

    # Final Result
    log("Auto-fixes complete. Signaling client for compilation.", "system")
    return {
        "files": files,
        "current_step": "compilation_complete",
        "compile_phase": "complete",
        "diagnostic_report": "VFS mode: Auto-fixes applied.",
        "logs": logs
    }
