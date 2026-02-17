# VFS Implementation - Sandpack + IndexedDB

## Overview

This document describes the complete VFS (Virtual File System) implementation that provides:
- **File storage**: Browser IndexedDB (persistent across page refreshes)
- **Code bundling/preview**: Sandpack (@codesandbox/sandpack-client) — instant in-browser bundling, no npm install
- **Preview serving**: Sandpack's CRA bundler renders directly inside an iframe
- **File download**: JSZip-based ZIP export of all project files

### Architecture

```
CURRENT ARCHITECTURE:
  Agents -> state["files"] only (no disk writes)
         -> SSE streams individual "file" events to browser
         -> Browser stores in IndexedDB (VFSStore)
         -> On "compile_signal", loads files from IndexedDB
         -> Sandpack bundles React code instantly in-browser (no npm install)
         -> Preview rendered inside iframe by Sandpack's CRA bundler
         -> Tailwind CSS loaded via CDN (https://cdn.tailwindcss.com)
         -> Download ZIP via JSZip

PREVIOUS ARCHITECTURE (replaced):
  WebContainers (StackBlitz) — required COOP/COEP headers, SharedArrayBuffer,
  npm install in browser (slow/hanging), StackBlitz POST API fallback.
  All removed and replaced by Sandpack.
```

### Why Sandpack replaced WebContainers

| Issue | WebContainers | Sandpack |
|-------|--------------|----------|
| npm install | Runs in browser, frequently hangs (60s+ timeout) | No npm install — bundler resolves deps from CDN instantly |
| Special headers | Requires COOP/COEP (`Cross-Origin-Embedder-Policy`, `Cross-Origin-Opener-Policy`) | No special headers needed |
| SharedArrayBuffer | Required (`window.crossOriginIsolated` must be true) | Not required |
| Boot time | 5-15 seconds to boot WebContainer VM | < 1 second to load bundler |
| Bundle size | Large (@webcontainer/api) | Small (@codesandbox/sandpack-client) |
| Fallback needed | StackBlitz POST API fallback for npm install failures | No fallback needed |

---

## File Architecture (3 Layers)

### Layer 1: VFSStore (IndexedDB) — `frontend/vfs.js`

Browser-side persistent file storage. Unchanged from original implementation.

- **Database**: `vibe_vfs`, **Object Store**: `files`
- **Key format**: `{projectId}/{path}`
- **Index**: `projectId` for project-level queries, `projectPath` for unique path lookups
- **Methods**: `open()`, `saveFile()`, `getFile()`, `getAllFiles()`, `deleteFile()`, `deleteProject()`, `listProjects()`

### Layer 2: SandpackManager — `frontend/vfs.js`

Replaced `WebContainerManager`. Uses `@codesandbox/sandpack-client` loaded from esm.sh CDN.

**Key methods:**
- `_ensureLoaded()` — Dynamic import of `loadSandpackClient` from `https://esm.sh/@codesandbox/sandpack-client`
- `_convertFiles(files)` — Converts project files to Sandpack format with Vite→CRA translation:
  - Skips Vite config files (`vite.config.js`, `tailwind.config.js`, `postcss.config.js`, root `index.html`)
  - Skips server-side files (`/services/*`, `/server/*`, `/backend/*` — NOT `/src/services/*`)
  - Skips test files (`*.test.*`, `*.spec.*`)
  - Ensures `/public/index.html` exists (CRA requirement)
  - **CRITICAL**: Always creates `/src/index.js` bridge file when it doesn't exist:
    - If `/src/index.jsx` exists → `/src/index.js` imports `./index.jsx`
    - If `/src/main.jsx` exists → `/src/index.js` imports `./main.jsx` (Vite convention)
    - This is required because CRA's entry point is hardcoded to `/src/index.js`. Without the bridge, the template's default `index.js` runs instead of the user's code → white screen.
- `_extractDependencies(files)` — Parses `package.json`, ensures `react`/`react-dom`, removes Vite-specific deps
- `_detectEntry()` — Always returns `/src/index.js` (guaranteed to exist via bridge)
- `createPreview(iframeEl, files)` — Clears iframe `srcdoc`, calls `loadSandpackClient()` with `template: 'react'`
- `updateFiles(files)` — Hot-updates files via `client.updateSandbox()`
- `destroy()` — Unsubscribes listener, destroys client
- `isActive()` — Returns whether a Sandpack client is currently running

**Sandpack client options:**
```javascript
loadSandpackClient(iframe, {
    files: sandpackFiles,      // Converted files
    dependencies: deps,         // Extracted from package.json
    entry: '/src/index.js',    // Always CRA entry
    template: 'react'          // CRA environment (JSX transpilation)
}, {
    externalResources: ['https://cdn.tailwindcss.com'],
    showErrorScreen: true,
    showLoadingScreen: true
})
```

**Sandpack message listener:**
- `start` — Bundling started
- `status` — Progress: `installing-dependencies`, `transpiling`, `evaluating`, `idle`
- `done` — Bundling complete, preview ready
- `action` (show-error) — Bundler error
- `console` — Console output from preview

### Layer 3: VFSCoordinator — `frontend/vfs.js`

Orchestrates SSE → IndexedDB → Sandpack flow.

- `init(previewIframe)` — Takes iframe reference, opens IndexedDB, wires Sandpack callbacks
- `handleFileEvent(projectId, path, content, agent)` — Stores file in IndexedDB (no hot-update during streaming)
- `handleCompileSignal(projectId)` — Loads all files from IndexedDB, calls `createPreview()` or `updateFiles()`
- `loadProject(projectId)` — Loads files from IndexedDB for page refresh
- `teardown()` — Destroys Sandpack client
- **Callbacks**: `onFileReceived`, `onCompileStart`, `onCompileComplete`, `onCompileError`, `onTerminalOutput`
- **Safety timeout**: 60s — if Sandpack `done` event never fires, marks compile as complete

**Exported globals**: `window.VFSStore`, `window.SandpackManager`, `window.VFSCoordinator`

---

## All Files Modified

### Agent Files (10 agents — disk writes removed)

These changes are unchanged from the original VFS migration. All disk writes commented out, replaced with VFS log messages. State updates remain intact.

| # | File | Change |
|---|------|--------|
| 1 | `agents/generator/agent.py` | Removed 2 disk write blocks |
| 2 | `agents/validator/agent.py` | Removed disk persistence, fixed parse-failure message |
| 3 | `agents/validator/prompt.md` | Relaxed rules for bundler environment |
| 4 | `agents/debugger/agent.py` | Removed disk deletion + persistence |
| 5 | `agents/editor/agent.py` | Removed disk persistence |
| 6 | `agents/linker/agent.py` | Removed disk deletion + persistence |
| 7 | `agents/ui_specialist/agent.py` | Removed disk persistence |
| 8 | `agents/backend_architect/agent.py` | Removed disk writes |
| 9 | `agents/react_specialist/agent.py` | Removed disk writes |
| 10 | `agents/image_generator/agent.py` | Removed disk writes, added base64 data URI storage |
| 11 | `agents/compiler/agent.py` | Complete rewrite — auto-fixes on state, no subprocess |

### Backend Files

#### 12. `apps/api/main.py`

**Current state:**
- **COOP/COEP middleware: REMOVED** — Sandpack does not require `Cross-Origin-Embedder-Policy` or `Cross-Origin-Opener-Policy` headers (those were WebContainer/SharedArrayBuffer requirements)
- `serve_project_files` endpoint: Still commented out (preview served by Sandpack in browser)
- CORS middleware: Active (`allow_origins=["*"]`)
- **Startup handler**: Calls `init_db()` and `init_checkpointer()` to ensure database and checkpoint tables exist
- Mimetypes: `.js`/`.jsx` registered as `application/javascript`

#### 13. `apps/api/routes/generate.py`

**SSE event types** (unchanged from original VFS):
1. `"file"` — Streams individual file updates to client
2. `"compile_signal"` — Tells browser to start Sandpack preview

**Checkpoint error handling** (added):
- Checkpoint retrieval wrapped in try/except with fallback to fresh state
- Calls `reset_checkpointer()` on stale connection errors
- Final checkpoint retrieval also wrapped with non-fatal error handling

#### 14. `apps/api/routes/report.py`

Unchanged — self-healing disabled in VFS mode.

#### 15. `apps/api/workflow_runner.py`

**Updated for session memory:**
- Now imports and uses `create_workflow_with_memory()` (was using stateless `create_workflow()`)
- Loads previous state from checkpoints before running workflow
- Falls back to DB-based state loading if checkpoints fail
- Passes `thread_id` in config for checkpoint association
- Removed `mcp_config` from state (not in CodebaseState schema)

#### 16. `graph/router.py`

Unchanged — `route_validator()` uses explicit `current_step == "needs_fix"` check only.

#### 17. `memory/project_store.py`

**Current state:**
- `save_snapshot()` saves metadata to Supabase, code files to ChromaDB (via `code_store`)
- `get_latest()` loads metadata from Supabase + code files from ChromaDB (no disk merge)
- `skip_chromadb` parameter available to avoid double-save when caller already handled ChromaDB

### Frontend Files

#### 18. `frontend/vfs.js` (Complete Rewrite — Sandpack)

See **Layer 2: SandpackManager** section above for full details.

**Key differences from WebContainer version:**
| Aspect | WebContainerManager (old) | SandpackManager (current) |
|--------|---------------------------|---------------------------|
| CDN | `@webcontainer/api` via esm.sh | `@codesandbox/sandpack-client` via esm.sh |
| Boot | `WebContainer.boot()` — slow, needs COOP/COEP | `loadSandpackClient()` — instant, no headers |
| File format | FileSystemTree (nested dirs) | Flat `{"/path": {code: "..."}}` |
| Dependencies | `npm install` in browser (hangs often) | Resolved from CDN instantly |
| Dev server | Runs Vite dev server, returns URL | CRA bundler renders directly in iframe |
| Hot update | `writeFile()` per file | `updateSandbox()` diffs all files |
| Cleanup | None (singleton VM) | `client.destroy()` |
| File conversion | Direct mount | Vite→CRA translation (skip configs, bridge entry, filter server files) |

#### 19. `frontend/index.html`

**Current state:**

**A. Script imports:**
```html
<script src="/static/vfs.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js"></script>
```

**B. Removed:**
- StackBlitz "Open in StackBlitz" button from preview header
- `allow="cross-origin-isolated"` attribute from preview iframe
- `crossOriginIsolated` check in `syncPreview()`
- `openInStackBlitz()` function (~47 lines)
- `embedInStackBlitz()` function (~49 lines)
- `generateClientSidePreview()` function (~185 lines of dead Babel fallback code)

**C. Terminal tab:**
- Header: "Sandpack Terminal" (was "WebContainer Terminal")
- `clearTerminal()` references `sandpackManager` (was `webContainerManager`)

**D. VFS initialization** (`DOMContentLoaded`):
```javascript
vfsCoordinator = new VFSCoordinator();
const previewIframe = document.getElementById('preview-frame');
await vfsCoordinator.init(previewIframe);
// Wire callbacks: onFileReceived, onCompileStart, onCompileComplete, onCompileError, onTerminalOutput
```

**E. `syncPreview()` logic:**
1. No project → "New Session" placeholder
2. Sandpack active (`sandpackManager.isActive()`) → don't interfere, show "Sandpack Preview"
3. Sandpack bundling (`isCompiling`) → show spinner + "Sandpack Bundling..."
4. Static HTML → render via `srcdoc`
5. React project not compiled → "Preview Waiting" + "Click Run to compile manually"

**F. `loadProject()` flow:**
1. Clear IndexedDB for previous project
2. Teardown Sandpack (`vfsCoordinator.teardown()`)
3. Fetch metadata from Supabase, files from ChromaDB
4. Populate IndexedDB with ChromaDB files
5. Trigger Sandpack preview if `package.json` exists
6. Auto-switch to Terminal tab

**G. Download button** (Explorer header):
- Download icon next to file count
- `downloadProject()` function uses JSZip to create ZIP of all `currentFiles`
- ZIP named from `lastState.user_intent` (sanitized) or project ID

**H. `handleStreamChunk()` SSE handling:**
- `"file"` event: Updates `currentFiles`, renders file list, stores in IndexedDB via VFSCoordinator
- `"compile_signal"` event: Triggers `vfsCoordinator.handleCompileSignal()`, switches to Terminal tab

---

## Summary Tables

### What Stays the Same

| Component | Status |
|-----------|--------|
| All agent LLM logic (prompts, JSON parsing, state updates) | Unchanged |
| State machine (CodebaseState schema, workflow graph) | Unchanged |
| Self-healing loop (validator/debugger/editor/linker cycle) | Unchanged (routing logic fixed) |
| Database persistence (Project, ChatMessage, checkpoint tables) | Unchanged |
| SSE streaming (file, compile_signal, status, reasoning, result, chat) | Unchanged |
| LangGraph checkpointing (PostgreSQL) | Unchanged |
| ChromaDB code file storage | Unchanged |
| IndexedDB (VFSStore — Layer 1) | Unchanged |

### What Changed (WebContainers → Sandpack)

| Component | WebContainers (old) | Sandpack (current) |
|-----------|--------------------|--------------------|
| Preview engine | WebContainer VM + Vite dev server | Sandpack CRA bundler |
| CDN dependency | `@webcontainer/api` | `@codesandbox/sandpack-client` |
| npm install | In-browser (slow, often hangs) | Not needed (CDN resolution) |
| Server headers | COOP/COEP required | None required |
| Fallback | StackBlitz POST API | None needed |
| File format | FileSystemTree (nested) | Flat `{"/path": {code}}` with Vite→CRA translation |
| Tailwind | Installed via npm in WebContainer | CDN (`cdn.tailwindcss.com`) as external resource |
| Boot time | 5-15s | < 1s |
| iframe control | Sets `iframe.src` to dev server URL | Sandpack manages iframe directly |
| Dead code removed | - | `generateClientSidePreview()`, `openInStackBlitz()`, `embedInStackBlitz()` |

---

## Bug Fixes Applied

### Original VFS Migration Bugs (unchanged)

| # | Bug | File | Fix |
|---|-----|------|-----|
| 1 | Router false positive on "fail" substring | `graph/router.py` | Check `current_step == "needs_fix"` only |
| 2 | Validator prompt incompatible with bundler | `agents/validator/prompt.md` | Allow `BrowserRouter`, `React.lazy()`, extension-less imports |
| 3 | retry_count double-counting | `apps/api/routes/generate.py` | Direct assignment instead of accumulation |
| 4 | HumanMessage not JSON serializable | `apps/api/routes/generate.py` | `sanitize_state()` before merge |
| 5 | Infinite self-healing loop | `report.py`, `index.html` | Disabled self-healing trigger |

### Sandpack Migration Bugs

| # | Bug | File | Fix |
|---|-----|------|-----|
| 6 | White screen — `srcdoc` blocks `src` | `frontend/vfs.js` | Clear `srcdoc` and set `src='about:blank'` before `loadSandpackClient()` |
| 7 | White screen — CRA entry mismatch | `frontend/vfs.js` | Always create `/src/index.js` bridge file. When `template:'react'` is used, Sandpack's template provides a default `/src/index.js`. If user only has `/src/index.jsx` (different file), the template's default runs → blank. Bridge overrides template default. |
| 8 | Server-side files crash bundler | `frontend/vfs.js` | Filter `/services/*`, `/server/*`, `/backend/*` (root-level, not under `/src/`) |
| 9 | Test files bloat bundle | `frontend/vfs.js` | Filter `*.test.*`, `*.spec.*` files |

---

## Dependencies

### Browser-side (loaded via CDN)
- `@codesandbox/sandpack-client` — via `https://esm.sh/@codesandbox/sandpack-client` (dynamic import)
- `jszip` — via `https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js` (script tag)
- `tailwindcss` — via `https://cdn.tailwindcss.com` (injected by Sandpack as external resource)

### Server-side (Python)
- No WebContainer-specific dependencies
- No COOP/COEP middleware needed
- Standard FastAPI CORS middleware only

### Removed Dependencies
- `@webcontainer/api` — no longer loaded
- `COOPCOEPMiddleware` — removed from `main.py`
- StackBlitz SDK/POST API — all references removed

---

## Testing Checklist

1. Start FastAPI server — verify NO COOP/COEP headers (not needed)
2. Submit a project generation request
3. Verify SSE stream includes `"file"` events with content (Network tab)
4. Verify files appear in IndexedDB (DevTools > Application > IndexedDB > `vibe_vfs`)
5. Verify files appear in Codebase tab file explorer during generation
6. Verify `"compile_signal"` triggers Sandpack preview
7. Verify Terminal tab shows Sandpack messages: `[start]`, `[status]`, `[done]`
8. Verify preview iframe renders the React app (not white screen)
9. Verify `/src/index.js` bridge file logged: `Created bridge /src/index.js -> /src/index.jsx`
10. Verify server-side files filtered: `Skipping non-client file: /services/server.js`
11. Verify project files saved to ChromaDB (DB backup still works)
12. Verify loading a project from history populates IndexedDB and triggers Sandpack
13. Verify "Run" button in preview header triggers manual compile
14. Verify download button creates ZIP with all project files
15. Verify no files created in `frontend/p/` on server
16. Verify no infinite self-healing loop on preview errors
