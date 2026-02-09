import os
import subprocess
import asyncio
import httpx
import time
import re
from graph.state import CodebaseState
from langchain_core.messages import SystemMessage, HumanMessage

async def run_compiler(state: CodebaseState):
    logs = []
    def log(msg, source="compiler"):
        try:
            print(f"[{source.upper()}] {msg}")
        except UnicodeEncodeError:
            safe_msg = msg.encode("ascii", errors="replace").decode("ascii")
            print(f"[{source.upper()}] {safe_msg}")
        logs.append({"content": msg, "source": source})

    log("=== [COMPILER STARTING] ===")
    
    project_id = state.get("project_id")
    if not project_id:
        log("No project_id found for compilation.", "error")
        return {"current_step": "compilation_skipped", "errors": ["No project_id found."], "logs": logs}

    # Resolve project path
    base_path = os.path.abspath(f"frontend/p/{project_id}")
    if not os.path.exists(base_path):
        log(f"Project directory not found: {base_path}", "error")
        return {"current_step": "compilation_failed", "errors": [f"Directory not found: {base_path}"], "logs": logs}

    # Helper to run shell commands
    async def run_command_safe(cmd, cwd):
        def _run():
            try:
                # Use shell=True for Windows command compatibility (npm usually needs it)
                result = subprocess.run(
                    cmd, 
                    shell=True, 
                    cwd=cwd, 
                    capture_output=True, 
                    text=True, 
                    encoding='utf-8',
                    errors='replace'
                )
                return result.stdout, result.stderr, result.returncode
            except Exception as e:
                return "", str(e), 1

        log(f"Executing: {cmd} in {cwd}")
        return await asyncio.to_thread(_run)

    # Helper to verify URLs (Shared across phases)
    async def verify_url(url, timeout=30, expected_text=None, process=None):
        start_time = time.time()
        async with httpx.AsyncClient() as client:
            while time.time() - start_time < timeout:
                # CHECK IF PROCESS DIED
                if process and process.poll() is not None:
                    stdout, stderr = process.communicate()
                    return False, 0, f"Process died unexpectedly.\nSTDERR: {stderr}\nSTDOUT: {stdout}"
                
                try:
                    resp = await client.get(url, timeout=2.0)
                    if resp.status_code == 200:
                        if expected_text and expected_text not in resp.text:
                            log(f"URL {url} reachable but content mismatch. Retrying...", "warning")
                        else:
                            return True, resp.status_code, ""
                except Exception as e:
                    pass
                await asyncio.sleep(2)
        return False, 0, "Timeout reaching server"

    # --- OPTIMIZATION: CONFIG FIXES ---
    async def _auto_fix_config():
        vite_config_path = os.path.join(base_path, "vite.config.js")
        if os.path.exists(vite_config_path):
            try:
                content = await asyncio.to_thread(lambda: open(vite_config_path, "r", encoding="utf-8").read())
                # Detect the "load-js-files-as-jsx" hallucination
                if "load-js-files-as-jsx" in content or "optimizeDeps" in content:
                    log("Auto-Fix: Detected broken/hallucinated Vite plugin logic. Sanitizing config...", "system")
                    safe_config = "import { defineConfig } from 'vite'\nimport react from '@vitejs/plugin-react'\n\nexport default defineConfig({\n  plugins: [react()],\n  build: { outDir: 'dist' },\n  server: { host: true, strictPort: true }\n})"
                    await asyncio.to_thread(lambda: open(vite_config_path, "w", encoding="utf-8").write(safe_config))
            except Exception as e:
                log(f"Failed to sanitize vite.config.js: {e}", "warning")

    await _auto_fix_config()
    
    # --- OPTIMIZATION: CODE FIXES ---
    async def _auto_fix_code():
        # 1. Ensure App.jsx has "import React"
        app_jsx_path = os.path.join(base_path, "src", "App.jsx")
        if os.path.exists(app_jsx_path):
             try:
                content = await asyncio.to_thread(lambda: open(app_jsx_path, "r", encoding="utf-8").read())
                if "import React" not in content:
                    log("Auto-Fix: Injecting 'import React' into App.jsx", "system")
                    new_content = "import React from 'react';\n" + content
                    await asyncio.to_thread(lambda: open(app_jsx_path, "w", encoding="utf-8").write(new_content))
             except Exception as e:
                log(f"Failed to patch App.jsx: {e}", "warning")
        
        # 2. Path Hygiene: Ensure index.html uses RELATIVE ./src/index.jsx for Vite/Rollup
        index_html_path = os.path.join(base_path, "index.html")
        if os.path.exists(index_html_path):
            try:
                content = await asyncio.to_thread(lambda: open(index_html_path, "r", encoding="utf-8").read())
                import re
                if 'src="/src/index.jsx"' in content or 'src="src/index.jsx"' in content:
                    log("Auto-Fix: Normalizing index.html script tag to relative path...", "system")
                    new_content = re.sub(r'src="/src/index\.jsx"', 'src="./src/index.jsx"', content)
                    new_content = re.sub(r'src="src/index\.jsx"', 'src="./src/index.jsx"', new_content)
                    await asyncio.to_thread(lambda: open(index_html_path, "w", encoding="utf-8").write(new_content))
            except Exception as e:
                log(f"Failed to patch index.html: {e}", "warning")

        # 3. Vitest Hygiene: Ensure vite.config.js has test globals
        vite_config_path = os.path.join(base_path, "vite.config.js")
        if os.path.exists(vite_config_path):
            try:
                content = await asyncio.to_thread(lambda: open(vite_config_path, "r", encoding="utf-8").read())
                if "test:" not in content and "vitest" in content.lower():
                    log("Auto-Fix: Injecting Vitest config into vite.config.js...", "system")
                    # Naive injection before the last closing brace
                    if "export default defineConfig({" in content:
                        insertion = "\n  test: {\n    globals: true,\n    environment: 'jsdom',\n  },"
                        last_brace = content.rfind("})")
                        if last_brace != -1:
                            new_content = content[:last_brace] + insertion + content[last_brace:]
                            await asyncio.to_thread(lambda: open(vite_config_path, "w", encoding="utf-8").write(new_content))
            except Exception as e:
                log(f"Failed to patch vite.config.js: {e}", "warning")

        # 4. Disk Verification: Ensure mandatory files in state are definitely on disk
        files = state.get("files") or {}
        mandatory = ["package.json", "index.html", "src/index.jsx", "src/App.jsx", "src/index.css", "vite.config.js"]
        for rel_path in mandatory:
            full_path = os.path.join(base_path, rel_path)
            if not os.path.exists(full_path) and rel_path in files:
                log(f"Auto-Fix: Restoring missing mandatory file from state: {rel_path}", "system")
                try:
                    os.makedirs(os.path.dirname(full_path), exist_ok=True)
                    with open(full_path, "w", encoding="utf-8") as f:
                        f.write(files[rel_path]["content"])
                except Exception as e:
                    log(f"Failed to restore {rel_path}: {e}", "warning")
                
    await _auto_fix_code()

    # --- OPTIMIZATION: SYNTAX PRE-SCAN ---
    async def _pre_scan_syntax():
        log("Phase 0.5: Pre-scanning for common syntax errors...", "system")
        for root, _, files in os.walk(base_path):
            if "node_modules" in root or "dist" in root: continue
            for file in files:
                if file.endswith((".js", ".jsx")):
                    file_path = os.path.join(root, file)
                    try:
                        content = await asyncio.to_thread(lambda: open(file_path, "r", encoding="utf-8").read())
                        # Check for mismatched quotes in object keys (common AI error)
                        # Pattern: keyname' : or keyname' :
                        if re.search(r"[\w\d_]+'\s*:\s*['\"]", content) or re.search(r"['\"][\w\d_]+'\s*:\s*['\"]", content):
                            # This is a bit naive but catches the reported case: best_time_to_visit' : '...
                            log(f"Potential Syntax Error (Dangling Quote) detected in {file}", "warning")
                            return False, f"SYNTAX_ERROR: Dangling or mismatched quote detected in {file}. Check object keys."
                        
                        # Check for basic bracket balance
                        if content.count('{') != content.count('}') or content.count('[') != content.count(']'):
                            log(f"Potential Bracket Mismatch detected in {file}", "warning")
                            # We don't block here as some files might be intentionally partial, but we log it
                            
                    except Exception as e:
                        log(f"Pre-scan failed for {file}: {e}", "warning")
        return True, ""

    # Check for package.json
    package_json = os.path.join(base_path, "package.json")
    if not os.path.exists(package_json):
        log("No package.json found. Skipping compilation.")
        return {"current_step": "compilation_skipped", "logs": logs}
    
    project_path = base_path 
    compile_phase = state.get("compile_phase") or "install"
    log(f"Current Phase: {compile_phase}")

    # --- PHASE 0: DEPENDENCY AUDIT ---
    async def _audit_dependencies():
        log("Phase 0: Auditing dependencies...")
        pkg_path = os.path.join(base_path, "package.json")

        try:
            import re
            import json
            
            with open(pkg_path, "r", encoding="utf-8") as f:
                pkg_data = json.load(f)
            
            deps = pkg_data.get("dependencies", {})
            dev_deps = pkg_data.get("devDependencies", {})
            all_known = set(deps.keys()) | set(dev_deps.keys()) | {"react", "react-dom", "vite"}
            
            missing = set()
            # Scan all .js, .jsx files
            for root, _, files in os.walk(base_path):
                if "node_modules" in root or "dist" in root: continue
                for file in files:
                    if file.endswith((".js", ".jsx")):
                        file_path = os.path.join(root, file)
                        content = await asyncio.to_thread(lambda: open(file_path, "r", encoding="utf-8").read())
                        
                        # Match imports: import ... from 'package' OR import 'package' OR import('package')
                        # Handles simple package names and scoped packages
                        import_matches = re.findall(r"(?:import|from|import\s*\()\s*['\"](@?[\w\d\-\./]+)['\"]", content)
                        # Match requires: require('package')
                        require_matches = re.findall(r"require\(['\"](@?[\w\d\-\./]+)['\"]", content)
                        
                        for Match in import_matches + require_matches:
                            # Basic filtering to get root package name
                            pkg = Match.split('/')[0]
                            if Match.startswith('@'):
                                parts = Match.split('/')
                                if len(parts) >= 2:
                                    pkg = f"{parts[0]}/{parts[1]}"
                            
                            # Ignore local imports and built-ins
                            if pkg.startswith(('.', '/')) or pkg in ["fs", "path", "os", "crypto", "stream", "http", "https", "url", "util"]:
                                continue
                                
                            if pkg not in all_known:
                                missing.add(pkg)

            if missing:
                log(f"[AUDIT] Detected missing dependencies: {', '.join(missing)}. Syncing package.json...", "system")
                for m in missing:
                    deps[m] = "latest"
                pkg_data["dependencies"] = deps
                await asyncio.to_thread(lambda: open(pkg_path, "w", encoding="utf-8").write(json.dumps(pkg_data, indent=2)))
                log("[AUDIT] package.json updated.", "system")
            else:
                log("[AUDIT] Dependency sync complete (no missing packages found).")

        except Exception as e:
            log(f"Dependency audit failed: {e}", "warning")

    # --- PHASE 1: INSTALL ---
    if compile_phase == "install":
        await _audit_dependencies()
        log("Phase 1: Installing dependencies...")
        
        # Root Install
        stdout, stderr, code = await run_command_safe("npm install --no-audit --no-fund", project_path)
        
        # Backend-specific Install (if separate folder exists)
        backend_dir = os.path.join(project_path, "backend")
        if os.path.exists(os.path.join(backend_dir, "package.json")):
            log("Detected separate backend package.json. Installing backend dependencies...", "system")
            await run_command_safe("npm install --no-audit --no-fund", backend_dir)

        if code != 0:
            log(f"Install failed: {stderr[:200]}", "error")
            return {
                "current_step": "build_error",
                "diagnostic_report": f"INSTALLATION FAILURE (npm install):\n{stderr}\n{stdout}",
                "fix_instructions": "Review package.json dependencies for version conflicts or typos. Ensure all dependencies are valid.",
                "errors": [f"npm install failed: {stderr}"],
                "retry_count": state.get("retry_count", 0) + 1,
                "logs": logs or [],
                "compile_phase": "install"
            }
        
        # Backend-specific Install (if separate folder exists)
        backend_dir = os.path.join(project_path, "backend")
        if os.path.exists(os.path.join(backend_dir, "package.json")):
            log("Detected separate backend package.json. Installing backend dependencies...", "system")
            be_stdout, be_stderr, be_code = await run_command_safe("npm install --no-audit --no-fund", backend_dir)
            if be_code != 0:
                log(f"Backend install failed: {be_stderr[:200]}", "error")
                return {
                    "current_step": "build_error",
                    "diagnostic_report": f"BACKEND INSTALLATION FAILURE (npm install in backend/):\n{be_stderr}\n{be_stdout}",
                    "fix_instructions": "Fix dependencies in backend/package.json.",
                    "errors": [f"Backend npm install failed: {be_stderr}"],
                    "retry_count": state.get("retry_count", 0) + 1,
                    "logs": logs,
                    "compile_phase": "install"
                }

        log("Install passed. Moving to Build phase.", "system")
        return {
            "current_step": "compilation_progress",
            "compile_phase": "build",
            "logs": logs or []
        }

    # --- PHASE 2: BUILD ---
    if compile_phase == "build":
        # Syntax Pre-Scan
        success, err_msg = await _pre_scan_syntax()
        if not success:
            return {
                "current_step": "build_error",
                "diagnostic_report": f"PRE-BUILD SYNTAX CHECK FAILED:\n{err_msg}",
                "fix_instructions": "Fix the reported syntax error (mismatched quotes or brackets) in the component files.",
                "errors": [err_msg],
                "retry_count": state.get("retry_count", 0) + 1,
                "logs": logs,
                "compile_phase": "build"
            }

        log("Phase 2: Building project...")
        stdout, stderr, code = await run_command_safe("npm run build", project_path)
            
        if code != 0:
            # --- AUTO-FIX: Missing index.css ---
            # Verified common issue: Vite fails if src/index.css is missing.
            if 'Could not resolve "./index.css"' in stderr or 'Could not resolve "./index.css"' in stdout:
                 log("[AUTO-FIX] Detected missing index.css. Injecting default Tailwind CSS...", "system")
                 css_path = os.path.join(project_path, "src", "index.css")
                 
                 # Ensure src exists
                 os.makedirs(os.path.dirname(css_path), exist_ok=True)
                 
                 default_css = "@tailwind base;\n@tailwind components;\n@tailwind utilities;\n\nhtml, body { height: 100%; width: 100%; overflow-x: hidden; }"
                 with open(css_path, "w", encoding="utf-8") as f:
                     f.write(default_css)
                     
                 log("[AUTO-FIX] Created src/index.css. Retrying build...", "system")
            # RETRY BUILD (Internal Loop)
                 stdout, stderr, code = await run_command_safe("npm run build", project_path)
            
            if code != 0:
                log(f"Build failed: {stderr[:200]}", "error")
                full_log = f"{stdout}\n{stderr}"
                
                diagnostic_prefix = "Build Compilation Failed"
                fix_hint = "Check for syntax errors, missing imports, or incorrect Vite configuration."
                
                if "Could not resolve" in full_log or "Module not found" in full_log:
                    diagnostic_prefix = "MISSING_FILE"
                    fix_hint = "A file is imported but does not exist. Create the missing file."
                elif "SyntaxError" in full_log:
                    diagnostic_prefix = "SYNTAX_ERROR"
                    fix_hint = "Fix the syntax error in the code."
                    
                return {
                    "current_step": "build_error",
                    "diagnostic_report": f"BUILD FAILURE (npm run build) - {diagnostic_prefix}:\n{full_log}",
                    "fix_instructions": fix_hint,
                    "errors": [f"npm run build failed: {stderr}"],
                    "retry_count": state.get("retry_count", 0) + 1,
                    "logs": logs,
                    "compile_phase": "build"
                }

        # Verify Dist
        dist_path = os.path.join(project_path, "dist")
        if not os.path.exists(dist_path):
            log("Build finished but 'dist' directory missing.", "error")
            return {
                "current_step": "build_error",
                "diagnostic_report": "BUILD VERIFICATION FAILURE: 'dist' folder not found after build.",
                "fix_instructions": "Ensure vite.config.js is configured to output to 'dist'.",
                "errors": ["Missing dist directory"],
                "retry_count": state.get("retry_count", 0) + 1, 
                "logs": logs,
                "compile_phase": "build"
            }
            
        log("Build passed. Moving to Dev Check phase.", "system")
        return {
            "current_step": "compilation_progress",
            "compile_phase": "dev_check",
            "logs": logs
        }

    # --- PHASE 3: DEV CHECK (Runtime) ---
    if compile_phase == "dev_check":
        log("Phase 3: Verify Runtime (Dev Server)...")
        
        # [MOVED UP] verify_url definition was here

        # Start dev server
        try:
            # Use a separate process group or shell to ensure we can kill the whole tree
            process = subprocess.Popen(
                "npm run dev",
                cwd=project_path,
                shell=True,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
                encoding='utf-8',
                errors='replace'
            )
            
            # Wait for reachability
            # Vite default is usually 5173, but let's check if we can find it in logs or assume default
            dev_url = "http://localhost:5173"
            log(f"Waiting for dev server at {dev_url}...")
            
            success, status, err = await verify_url(dev_url, timeout=45, expected_text='id="root"', process=process)
            
            # Cleanup
            process.terminate()
            try:
                # Wait a bit for graceful exit
                await asyncio.sleep(1)
                if process.poll() is None:
                    process.kill()
            except: pass

            if not success:
                log(f"Dev server verification failed: {err}", "error")
                return {
                    "current_step": "build_error",
                    "diagnostic_report": f"RUNTIME FAILURE: Dev server at {dev_url} was not reachable or did not render correctly within 45 seconds.",
                    "fix_instructions": "The app built but failed to start correctly. Check for runtime errors in App.jsx or main entry points. Ensure 'id=\"root\"' exists in index.html.",
                    "errors": [f"Dev server unreachable: {err}"],
                    "retry_count": state.get("retry_count", 0) + 1,
                    "logs": logs,
                    "compile_phase": "dev_check"
                }

        except Exception as e:
            log(f"Failed to start/verify dev server: {e}", "error")
            return {
                "current_step": "build_error",
                "diagnostic_report": f"RUNTIME STARTUP FAILURE: {e}",
                "fix_instructions": "The dev server could not be started. Check package.json scripts and vite.config.js.",
                "errors": [str(e)],
                "retry_count": state.get("retry_count", 0) + 1,
                "logs": logs,
                "compile_phase": "dev_check"
            }

        log(f"Dev server verified at {dev_url}. Moving to Test phase.", "system")
        return {
            "current_step": "compilation_progress",
            "compile_phase": "test",
            "logs": logs
        }

    # --- PHASE 4: FULLSTACK TEST & VERIFICATION ---
    if compile_phase == "test":
        log("Phase 4: Running automated tests (npm test)...")
        
        # Check if test script exists in package.json to avoid phantom failure
        pkg_path = os.path.join(project_path, "package.json")
        has_test = False
        try:
             import json
             with open(pkg_path, 'r') as f:
                 pkg = json.load(f)
                 if "test" in pkg.get("scripts", {}):
                     has_test = True
        except: pass

        if has_test:
            stdout, stderr, code = await run_command_safe("npm test", project_path)
            if code != 0:
                log(f"Tests failed: {stderr[:200]}", "error")
                return {
                    "current_step": "build_error",
                    "diagnostic_report": f"Automated Tests Failed:\n{stderr}\n{stdout}",
                    "fix_instructions": "Fix the test failures. This often indicates a component crashed on mount or a missing context.",
                    "errors": [f"npm test failed: {stderr}"],
                    "retry_count": 1,
                    "logs": logs,
                    "compile_phase": "test"
                }
            log("Frontend tests passed.", "system")
        else:
            log("No 'test' script found. Skipping frontend tests.", "warning")

        log("Phase 5: Verifying Backend Server (node backend/server.js)...")
        backend_server = os.path.join(base_path, "backend", "server.js")
        if os.path.exists(backend_server):
            try:
                process = subprocess.Popen(
                    "node backend/server.js",
                    cwd=base_path,
                    shell=True,
                    stdout=subprocess.PIPE,
                    stderr=subprocess.PIPE,
                    text=True,
                    encoding='utf-8',
                    errors='replace'
                )
                
                backend_url = "http://localhost:8001/api/health" # Or root if health missing
                log(f"Waiting for backend server at {backend_url}...")
                
                # Check health or root
                success, status, err = await verify_url(backend_url, timeout=20, process=process)
                if not success and "Process died" not in err:
                    log("Health check failed, trying root...", "warning")
                    success, status, err = await verify_url("http://localhost:8001/", timeout=10, process=process)

                if not success and "Process died" in err and "Cannot find package 'express'" in err:
                     log("[AUDIT FAILURE] Detected missing 'express' despite pre-install audit. Escalating...", "error")
                     # We no longer auto-install here because Audit should have caught it.
                     # If it reached here, something is fundamentally wrong with the package detection.

                # Cleanup
                process.terminate()
                try:
                    await asyncio.sleep(1)
                    if process.poll() is None:
                        process.kill()
                except: pass

                if not success:
                    log(f"Backend verification failed: {err}", "error")
                    return {
                        "current_step": "build_error",
                        "diagnostic_report": f"BACKEND RUNTIME FAILURE: Backend server at http://localhost:8001 was not reachable within 30 seconds.",
                        "fix_instructions": "The backend server failed to start correctly or is not listening on port 8001. Check backend/server.js for errors.",
                        "errors": [f"Backend unreachable: {err}"],
                        "retry_count": state.get("retry_count", 0) + 1,
                        "logs": logs,
                        "compile_phase": "dev_check"
                    }
                log("Backend server verified successfully.", "system")
            except Exception as e:
                log(f"Failed to start/verify backend: {e}", "error")
                return {
                    "current_step": "build_error",
                    "diagnostic_report": f"BACKEND STARTUP FAILURE: {e}",
                    "fix_instructions": "The backend server could not be started.",
                    "errors": [str(e)],
                    "retry_count": state.get("retry_count", 0) + 1,
                    "logs": logs,
                    "compile_phase": "dev_check"
                }

        return {
            "current_step": "compilation_complete",
            "diagnostic_report": "Build pipeline finished. All systems (FE + BE) verified.",
            "logs": logs or []
        }

    return {
        "current_step": "compilation_complete",
        "diagnostic_report": "Build pipeline finished (Fallback).",
        "logs": logs
    }
