# VFS Implementation - WebContainers + IndexedDB

## Overview

This document describes the complete VFS (Virtual File System) migration that moves:
- **File storage**: from server disk (`frontend/p/{project_id}/`) to browser IndexedDB
- **Code compilation**: from server-side subprocess (`npm install/build`) to browser-side WebContainers
- **Preview serving**: from server static file serving to WebContainer dev server URL in iframe

### Architecture Change

```
BEFORE:
  Agents -> Write files to disk (frontend/p/{project_id}/)
         -> npm install/build via subprocess on server
         -> Serve preview from disk via FastAPI static files
         -> Preview crash -> report_error -> server self-healing loop

AFTER:
  Agents -> state["files"] only (no disk writes)
         -> SSE streams individual files to browser
         -> Browser stores in IndexedDB + mounts in WebContainer
         -> npm install/build/dev runs in browser WebContainer
         -> Preview served from WebContainer dev server URL
         -> Preview crash -> no server callback (handled client-side)
```

---

## All Files Modified (18 files total)

---

### 1. `agents/generator/agent.py`

**Directory:** `agents/generator/`

**What changed:**
- Commented out 2 disk write blocks:
  - Lines ~142-155: Per-file persistence during generation (`os.path.join("frontend", "p", project_id, op_path)`)
  - Lines ~227-233: Safety net disk persistence after all files generated
- Added VFS mode log messages: `print(f"[GENERATOR] VFS mode - file stored in state: {op_path}")`
- State updates (`generated_files[op_path] = {...}`) remain unchanged

**Old Code (commented out):**
```python
# try:
#     project_id = state.get("project_id")
#     full_path = os.path.join("frontend", "p", project_id, op_path)
#     os.makedirs(os.path.dirname(full_path), exist_ok=True)
#     with open(full_path, "w", encoding="utf-8") as f:
#         f.write(op_content)
# except Exception as e:
#     ...
```

**New Code:**
```python
print(f"[GENERATOR] VFS mode - file stored in state: {op_path}")
```

---

### 2. `agents/validator/agent.py`

**Directory:** `agents/validator/`

**What changed:**
- Commented out failsafe disk persistence on structural failure (lines ~147-155)
- Commented out commit phase disk persistence on validation pass (lines ~260-267)
- Fixed parse-failure diagnostic message to avoid triggering false retry (see Bug Fix #1 below)
- Validation logic (structural checks, import integrity, duplicate detection) unchanged

**Bug Fix - Parse failure message:**
```python
# OLD: "diagnostic_report": "Diagnosis failed due to parsing error."
#      ^^^ Contains "fail" which triggered router false positive

# NEW: "diagnostic_report": "Validator skipped: LLM response could not be parsed. Proceeding to compilation."
```

---

### 3. `agents/validator/prompt.md`

**Directory:** `agents/validator/`

**What changed:** Updated validation rules for WebContainer environment.

**Rules removed/changed:**
| Rule | Old (Client-Side Preview) | New (WebContainer) |
|------|---------------------------|---------------------|
| Router | `HashRouter` REQUIRED, `BrowserRouter` is CRITICAL FAILURE | Both `BrowserRouter` and `HashRouter` ACCEPTABLE |
| Import Extensions | Must include `.jsx`/`.js` extensions, missing = FAILURE | Vite resolves automatically, missing = ACCEPTABLE |
| `React.lazy()` | BANNED (strict) | ALLOWED (WebContainer supports it) |
| `import()` dynamic | BANNED (strict) | ALLOWED (WebContainer supports it) |
| `process.env` | CRITICAL FAILURE | WARNING (should use `import.meta.env`) |
| Node.js modules | Banned in frontend | Still banned in `.jsx`/`.tsx` files |

**Added header note:**
```markdown
# NOTE: This project runs in a WebContainer environment (Vite dev server
# in the browser). Vite handles module resolution, so import extensions
# are NOT required. BrowserRouter works because there is a real dev server.
```

---

### 4. `agents/debugger/agent.py`

**Directory:** `agents/debugger/`

**What changed:**
- Commented out DELETE_FILE disk deletion (lines ~118-126)
- Commented out patch disk persistence (lines ~143-153)
- Added VFS log: `print(f"[DEBUGGER] VFS mode - fix applied in state: {path}")`
- MD5 duplicate prevention and state["files"] updates remain unchanged

---

### 5. `agents/editor/agent.py`

**Directory:** `agents/editor/`

**What changed:**
- Commented out disk persistence block (lines ~119-129)
- Added VFS log: `print(f"[EDITOR] VFS mode - file updated in state: {path}")`
- State file updates remain unchanged

---

### 6. `agents/linker/agent.py`

**Directory:** `agents/linker/`

**What changed:**
- Commented out DELETE_FILE disk deletion (lines ~78-83)
- Commented out patch disk persistence (lines ~107-115)
- Added VFS log: `print(f"[LINKER] VFS mode - patch applied in state: {path}")`

---

### 7. `agents/ui_specialist/agent.py`

**Directory:** `agents/ui_specialist/`

**What changed:**
- Commented out disk persistence block (lines ~55-64)
- Added VFS log: `print(f"[UI SPECIALIST] VFS mode - polish applied in state: {path}")`

---

### 8. `agents/backend_architect/agent.py`

**Directory:** `agents/backend_architect/`

**What changed:**
- Commented out disk write block (lines ~54-64)
- Added VFS log: `print(f"[BACKEND ARCHITECT] VFS mode - file stored in state: {path}")`

**Note:** This agent was missed in the initial VFS pass and was still writing to disk.

---

### 9. `agents/react_specialist/agent.py`

**Directory:** `agents/react_specialist/`

**What changed:**
- Commented out disk write block (lines ~57-67)
- Added VFS log: `print(f"[REACT SPECIALIST] VFS mode - file stored in state: {path}")`

**Note:** This agent was missed in the initial VFS pass and was still writing to disk.

---

### 10. `agents/image_generator/agent.py`

**Directory:** `agents/image_generator/`

**What changed:**
- Commented out disk directory creation (`project_hub_path = os.path.join(...)` + `os.makedirs()`)
- Commented out binary image write to disk (`with open(local_full_path, "wb") as f: f.write(img_data)`)
- Added base64 data URI storage for images in state
- Image fetching from external sources (loremflickr, unsplash, picsum) unchanged

**New Code:**
```python
import base64
img_b64 = base64.b64encode(img_data).decode('utf-8')
img["data_uri"] = f"data:image/png;base64,{img_b64}"
print(f"[IMAGE GENERATOR] VFS mode - image stored as data URI: {path}")
```

**Note:** This agent was missed in the initial VFS pass and was still writing binary files to disk.

---

### 11. `agents/compiler/agent.py` (Complete Rewrite)

**Directory:** `agents/compiler/`

**Old behavior:**
- 4-phase npm pipeline via subprocess: `npm install` -> `npm run build` -> `npm run dev` (10s timeout) -> `npm test`
- Read/write files from server disk
- Multiple subprocess calls with error handling

**New behavior (VFS passthrough mode):**
- Auto-fixes operate on `state["files"]` in memory (no disk I/O):
  1. Inject `import React from 'react'` into `src/App.jsx` if missing
  2. Normalize `index.html` script tags to relative paths (`./src/index.jsx`)
  3. Inject Vitest test config into `vite.config.js` if needed
  4. Check mandatory files exist in state (warnings only)
  5. Convert CommonJS (`module.exports`) to ESM (`export default`) for config files
- Returns `compile_phase: "complete"` immediately
- Actual npm operations now happen in the browser WebContainer
- All subprocess imports removed
- Old code preserved as commented `run_compiler_legacy` reference

---

### 12. `apps/api/main.py`

**Directory:** `apps/api/`

**What changed:**

**A. Added COOP/COEP middleware** (required for WebContainers/SharedArrayBuffer):
```python
class COOPCOEPMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request, call_next):
        response = await call_next(request)
        response.headers["Cross-Origin-Embedder-Policy"] = "credentialless"
        response.headers["Cross-Origin-Opener-Policy"] = "same-origin"
        return response

app.add_middleware(COOPCOEPMiddleware)
```

**B. Commented out `serve_project_files` endpoint** (lines ~79-113):
- Old: Served project files from `frontend/p/{project_id}/` with dist fallback and SPA routing
- New: Commented out entirely. Preview now served from WebContainer dev server in browser.
- Kept `/static` mount for dashboard assets and root route

---

### 13. `apps/api/routes/generate.py`

**Directory:** `apps/api/routes/`

**What changed:**

**A. Added new SSE event types** in the `astream` loop:

1. `"file"` event - streams individual file updates to client as agents produce them:
```json
{"type": "file", "path": "src/App.jsx", "content": "...", "agent": "generator", "project_id": "..."}
```

2. `"compile_signal"` event - sent after compiler finishes successfully, tells browser to start WebContainer compilation:
```json
{"type": "compile_signal", "project_id": "...", "content": "All files ready. Start WebContainer compilation."}
```

**B. Fixed `retry_count` double-counting bug:**
```python
# OLD (double-counted - validator already increments, then generate.py added again):
final_result["retry_count"] = final_result.get("retry_count", 0) + value
# Caused retry count to jump: 1 -> 2 -> 4 -> 8 instead of 1 -> 2 -> 3 -> 4

# NEW (use value directly since validator already increments from current state):
final_result["retry_count"] = value
```

**C. Fixed JSON serialization crash** (TypeError: HumanMessage not serializable):
```python
# OLD: Raw checkpoint state merged into already-sanitized result
sanitized_result.update(checkpoint_state)

# NEW: Sanitize checkpoint state first to convert LangChain message objects to dicts
sanitized_result.update(sanitize_state(checkpoint_state))
```

---

### 14. `apps/api/routes/report.py`

**Directory:** `apps/api/routes/`

**What changed:**
- Disabled self-healing workflow trigger in `report_error` endpoint
- Old: Every preview crash triggered `trigger_self_healing()` which ran the full agent pipeline in background
- New: Endpoint acknowledges error but does NOT trigger re-generation
- This fixes the infinite loop: preview crash -> report_error -> full re-generation -> preview crash -> repeat

**Old Code:**
```python
background_tasks.add_task(trigger_self_healing, project_id, report, store)
return {"status": "received", "action": "self-healing-started"}
```

**New Code:**
```python
print(f"[REPORT] ... (VFS mode: self-healing disabled)")
return {"status": "received", "action": "acknowledged_no_heal"}
```

---

### 15. `graph/router.py`

**Directory:** `graph/`

**What changed:** Fixed false positive in `route_validator()`.

**Bug:** The router had two conditions ORed together:
```python
# OLD:
if current_step == "needs_fix" or "fail" in state.get("diagnostic_report", "").lower():
```
The substring check `"fail" in diagnostic_report` caught the validator's own error message `"Diagnosis failed due to parsing error"` and routed to debugger even when the validator returned `current_step: "validation_complete"` (intending to skip).

```python
# NEW: Only check the explicit current_step flag
if current_step == "needs_fix":
```

---

### 16. `memory/project_store.py`

**Directory:** `memory/`

**What changed:**
- Commented out Active Sync disk reading in `get_latest()` method
- Old: `os.walk()` loop read all files from `frontend/p/{project_id}/` on disk and merged with DB (`merged_files = {**project.files, **disk_files}`)
- New: Returns DB files only (`merged_files = project.files`)
- `save_snapshot()` remains unchanged (still saves to PostgreSQL as backup)

**Old Code (commented out):**
```python
# disk_files = {}
# project_path = os.path.abspath(f"frontend/p/{project_id}")
# if os.path.exists(project_path):
#     for root, _, files in os.walk(project_path):
#         ...
#         disk_files[rel_path] = {"content": content, "language": ...}
# merged_files = {**project.files, **disk_files}
```

**New Code:**
```python
merged_files = project.files  # DB-only (no disk merge)
```

---

### 17. `frontend/vfs.js` (NEW FILE)

**Directory:** `frontend/`

**Purpose:** Core VFS module with three layers for browser-side file management and compilation.

#### Layer 1: VFSStore (IndexedDB)
- Database: `vibe_vfs`, Object Store: `files`
- Key format: `{projectId}/{path}`
- Index on `projectId` for project-level queries
- Methods: `saveFile()`, `getFile()`, `getAllFiles()`, `deleteFile()`, `deleteProject()`, `listProjects()`

#### Layer 2: WebContainerManager (@webcontainer/api)
- Singleton WebContainer instance management
- Converts flat file dict `{"src/App.jsx": {content: "..."}}` to WebContainer FileSystemTree format
- Methods: `boot()`, `mountProject()`, `writeFile()`, `installDependencies()`, `build()`, `startDevServer()`, `getDevServerURL()`
- Terminal output streaming via `onTerminalOutput` callback
- 60-second timeout for dev server startup

#### Layer 3: VFSCoordinator (Orchestration)
- Ties VFSStore and WebContainerManager together
- Called by SSE handler in index.html
- Methods:
  - `init()` - Initialize IndexedDB and wire callbacks
  - `handleFileEvent(projectId, path, content, agent)` - Store file in IndexedDB + hot-update WebContainer
  - `handleCompileSignal(projectId)` - Load files from IndexedDB -> mount in WebContainer -> npm install -> start dev server
  - `loadProject(projectId)` - Load from IndexedDB for page refresh
  - `getPreviewURL()` - Get WebContainer dev server URL
- UI callbacks: `onFileReceived`, `onCompileStart`, `onCompileComplete`, `onCompileError`, `onTerminalOutput`

---

### 18. `frontend/index.html`

**Directory:** `frontend/`

**What changed:**

**A. Added VFS script import:**
```html
<script src="/static/vfs.js"></script>
```
Note: Uses `/static/vfs.js` (not `./vfs.js`) because static files are served from the `/static` mount point.

**B. Added Terminal tab** in tab bar and terminal view panel:
- New tab button: `<button id="tab-terminal" onclick="switchTab('terminal')">`
- New view panel with status dot, clear button, and `<pre id="terminal-content">` for build logs
- `appendTerminalLine()` and `clearTerminal()` helper functions

**C. VFS initialization** in `DOMContentLoaded`:
- Creates `VFSCoordinator` instance
- Wires up UI callbacks for file received, compile start/complete/error, terminal output
- Updates preview iframe `src` to WebContainer URL when compilation completes

**D. Updated `handleStreamChunk()`** to handle new SSE event types:
- `"file"` event: Updates `currentFiles` in memory, updates file explorer, stores in IndexedDB via VFSCoordinator
- `"compile_signal"` event: Triggers WebContainer compilation, auto-switches to Terminal tab

**E. Updated `syncPreview()`:**
- First checks WebContainer dev server URL (`vfsCoordinator.getPreviewURL()`) — shows "Open in New Tab" button when available
- If WebContainer is compiling (`vfsCoordinator.isCompiling`): shows spinner + "Compiling..." message
- If `crossOriginIsolated` is false: shows error about missing COOP/COEP headers
- Otherwise shows "Waiting for WebContainer" status message
- Babel-based `generateClientSidePreview()` fallback is NO LONGER called (it always crashes)
- Static HTML projects still rendered inline via `srcdoc`

**F. Updated `loadProject()`:**
- Tries loading files from IndexedDB first via `vfsCoordinator.loadProject(id)`
- Falls back to DB files if IndexedDB is empty

**G. Disabled error reporting in fallback preview:**
- Commented out `fetch('/api/v1/projects/.../report_error')` in `generateClientSidePreview()`'s `window.onerror` handler
- This prevents the infinite self-healing loop when the Babel fallback preview crashes

**H. Updated `switchTab()`** to include `'terminal'` in the tab list.

---

## Summary Tables

### What Stays the Same

| Component | Status |
|-----------|--------|
| All agent LLM logic (prompts, JSON parsing, state updates) | Unchanged |
| State machine (CodebaseState schema, workflow graph) | Unchanged |
| Self-healing loop (validator/debugger/editor/linker cycle) | Unchanged (routing logic fixed) |
| Database persistence (Project, ChatMessage, checkpoint tables) | Unchanged |
| SSE streaming (existing event types) | Unchanged + 2 new types |
| LangGraph checkpointing (PostgreSQL) | Unchanged |
| `save_snapshot()` in project_store.py | Unchanged (DB backup) |

### What Changed

| Component | Before | After |
|-----------|--------|-------|
| File storage | Server disk `frontend/p/` | Browser IndexedDB |
| npm install/build | Server subprocess | Browser WebContainer |
| Preview | Server static file serving | WebContainer dev server URL |
| Agent disk writes | 10 agents write to disk | All disk writes commented out |
| Compiler agent | 4-phase npm pipeline | Auto-fixes on state + passthrough |
| Active Sync | Reads disk, merges with DB | DB-only (no disk) |
| SSE events | status/reasoning/console/result/chat | + file/compile_signal |
| Validator prompt | Strict client-side preview rules | Relaxed for WebContainer |
| Validator routing | Substring match on "fail" | Explicit `current_step` check only |
| Self-healing | Auto-triggers on preview crash | Disabled (VFS mode) |
| Preview error handler | Reports to server, triggers re-gen | Client-side only, no server callback |
| retry_count | Double-counted (1->2->4->8) | Direct assignment (1->2->3->4) |
| JSON serialization | Crashed on HumanMessage | Sanitized before serialization |

---

## Bug Fixes Applied During Implementation

### Bug Fix 1: Router false positive on validator parse failure
- **File:** `graph/router.py`
- **Problem:** `"fail" in diagnostic_report.lower()` caught the validator's own "Diagnosis failed" message
- **Fix:** Changed to check only `current_step == "needs_fix"`

### Bug Fix 2: Validator prompt incompatible with WebContainer
- **File:** `agents/validator/prompt.md`
- **Problem:** Rules mandated `HashRouter`, banned `React.lazy()`, required import extensions - all fine in WebContainer
- **Fix:** Updated rules to allow `BrowserRouter`, `React.lazy()`, extension-less imports

### Bug Fix 3: retry_count double-counting
- **File:** `apps/api/routes/generate.py`
- **Problem:** Validator returns `state.retry_count + 1`, then generate.py added that to `final_result.retry_count` again
- **Fix:** Changed to `final_result["retry_count"] = value` (direct assignment)

### Bug Fix 4: HumanMessage not JSON serializable
- **File:** `apps/api/routes/generate.py`
- **Problem:** Raw checkpoint state (with LangChain message objects) merged into already-sanitized result
- **Fix:** Applied `sanitize_state()` to checkpoint state before merging

### Bug Fix 5: Infinite self-healing loop
- **Files:** `apps/api/routes/report.py`, `frontend/index.html`
- **Problem:** Babel fallback preview always crashes on complex React apps → reports error to server → server runs full re-generation → new preview crashes → infinite loop
- **Fix:** Disabled self-healing trigger in `report_error` endpoint; removed `fetch()` call from preview error handler

### Bug Fix 6: vfs.js 404 Not Found
- **File:** `frontend/index.html`
- **Problem:** `<script src="./vfs.js">` resolved to `/vfs.js` but static files served from `/static/`
- **Fix:** Changed to `<script src="/static/vfs.js">`

### Bug Fix 7: Missing agents in VFS migration
- **Files:** `agents/backend_architect/agent.py`, `agents/react_specialist/agent.py`, `agents/image_generator/agent.py`
- **Problem:** Initial migration only covered 7 agents; these 3 were still writing to disk
- **Fix:** Commented out disk writes in all 3 agents

### Bug Fix 8: WebContainer boot() broken import chain
- **File:** `frontend/vfs.js`
- **Problem:** `boot()` tried to import `@anthropic-ai/webcontainer` (nonexistent package) first. When that failed, the error propagated to the outer `catch`, completely skipping the fallback import of `@webcontainer/api`. WebContainer never booted.
- **Fix:** Removed broken import chain. Single clean import: `import('https://esm.sh/@webcontainer/api')`. Added `window.crossOriginIsolated` pre-check with clear error message.

### Bug Fix 9: Babel fallback preview always crashes
- **File:** `frontend/index.html`
- **Problem:** When WebContainer wasn't available, `syncPreview()` fell back to `generateClientSidePreview()` (Babel-based JSX transpilation). This always crashes on complex React apps because it can't handle real imports, routing, hooks, etc. — showing an ugly "Preview Error" message.
- **Fix:** Replaced Babel fallback with informative status messages:
  - If WebContainer is compiling: shows spinner + "WebContainer Compiling..." + link to Terminal tab
  - If `crossOriginIsolated` is false: shows error explaining COOP/COEP headers are needed
  - If waiting: shows "Preview Waiting for WebContainer" with guidance

---

## Dependencies

- `@webcontainer/api` - loaded via ESM CDN (`https://esm.sh/@webcontainer/api`) as dynamic import in browser
- Browser with SharedArrayBuffer support (Chrome 96+ for `credentialless` COEP, Edge 96+)
- COOP/COEP headers on server responses (added via `COOPCOEPMiddleware` in `main.py`)
- `window.crossOriginIsolated` must be `true` for WebContainer to boot

---

## Testing Checklist

1. Start FastAPI server - verify COOP/COEP headers present in response headers
2. Submit a project generation request
3. Verify SSE stream includes `"file"` events with content (check browser Network tab)
4. Verify files appear in browser IndexedDB (DevTools > Application > IndexedDB > `vibe_vfs`)
5. Verify files appear in the Codebase tab file explorer during generation
6. Verify WebContainer boots and mounts files (check Terminal tab)
7. Verify `npm install` runs in WebContainer (check Terminal tab output)
8. Verify dev server starts and preview iframe loads from WebContainer URL
9. Verify project files are saved to PostgreSQL (DB backup still works)
10. Verify page refresh reloads project from IndexedDB
11. Verify no files created in `frontend/p/` on server
12. Verify no infinite self-healing loop on preview errors
13. Verify validator passes without false positives on `BrowserRouter` or missing import extensions
