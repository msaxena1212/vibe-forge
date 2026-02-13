# Editor Implementation Plan (Current State + Target Design)

## 1. Objective

Implement a robust **post-generation editing workflow** where:

1. A user asks for changes to an existing generated project.
2. Request is routed to the **Editor agent**.
3. Editor retrieves relevant code context from **project-scoped ChromaDB** (agentic RAG style).
4. Editor updates existing files and/or creates new files.
5. Changes are persisted to:
   - backend state/checkpoint
   - ChromaDB project collection
   - browser IndexedDB (via SSE file events)
6. Frontend triggers Sandpack rebuild/refresh so preview updates immediately.

This document is written for a coding agent to implement this safely in your current architecture.

---

## 2. Project Context (What This Project Is)

This project is a **multi-agent code generation and editing platform** using:

- **FastAPI** backend (`apps/api/`)
- **LangGraph** orchestration (`graph/`)
- **Specialized agents** (`agents/`)
- **Checkpoint memory** in PostgreSQL via LangGraph checkpointer (`utils/db.py`)
- **Project metadata/chat** in PostgreSQL (`memory/models.py`, `memory/project_store.py`)
- **Project code files** in ChromaDB (`utils/vector_store.py`)
- **Frontend VFS + preview** via IndexedDB + Sandpack (`frontend/vfs.js`, `frontend/index.html`)

The platform currently supports generation, editing, debugging, and chat-style requests over streaming NDJSON.

---

## 3. Current Status of Editor Flow (As-Is)

## 3.1 Entry points

- `/api/v1/action` classifies request intent (`apps/api/routes/action.py`).
- `/api/v1/edit` directly calls `stream_generator_wrapper(..., entry_point="editor")` (`apps/api/routes/edit.py`).

## 3.2 Problem in current orchestration

`stream_generator_wrapper` tries to start with `entry_point="editor"`, but when using memory workflow:

- `create_workflow_with_memory()` hardcodes entry point to `"router"` in `graph/workflow.py`.
- This can bypass deterministic editor-first behavior for edit requests.

## 3.3 Editor agent behavior today

Editor (`agents/editor/agent.py`) currently:

- Loads full file context from `state["files"]`.
- Optionally does RAG on **global** `codebase_index` using `VectorStore` (not project-scoped).
- Prompts LLM for JSON with:
  - `reasoning`
  - `files` mapping of modified file paths -> full file content
- Merges changed files into state.

## 3.4 File persistence behavior today

For generation route (`apps/api/routes/generate.py`):

- Streams `"file"` events to frontend.
- Saves each streamed file to Chroma (`code_store.save_single_file`).
- Batch-saves final files (`code_store.save_project_files`).
- Emits `"compile_signal"` so frontend runs Sandpack rebuild.

For wrapper route (`apps/api/workflow_runner.py`):

- Streams `"file_update"` events (not `"file"`).
- Does not emit `"compile_signal"`.
- Frontend currently listens for `"file"` and `"compile_signal"` only.

Result: edit/debug/chat via wrapper may not update VFS/preview consistently.

---

## 4. Target Behavior (To-Be)

For any change request on an existing project:

1. **Router/endpoint chooses Editor path** (or `/edit` is explicitly used).
2. Workflow starts deterministically at **Editor**.
3. Editor performs **project-scoped code retrieval** from Chroma collection of that `project_id`.
4. Editor identifies relevant files/sections, then outputs full updated file contents for touched files.
5. Backend streams file changes as `"file"` events (same contract as generate).
6. Backend persists each changed file into the same project collection in Chroma.
7. Backend emits `"compile_signal"` after editing phase completes so frontend triggers Sandpack rebuild.
8. Frontend VFS updates IndexedDB and preview refreshes automatically.

---

## 5. Scope of Required Changes

## 5.1 Routing and entry-point correctness

Goal: ensure edit requests truly start from editor.

Potential implementation options:

- Option A (preferred): add `create_workflow_with_memory(entry_point: str)` and set entry point dynamically.
- Option B: maintain separate memory-compiled graph variant for editor/debug entry.

Files:

- `graph/workflow.py`
- `apps/api/workflow_runner.py`
- `apps/api/routes/edit.py` (already sends `entry_point="editor"`)

## 5.2 Standardize streaming contract for frontend

Goal: wrapper and generate routes should emit same event schema.

Required:

- Stream changed files as:
  - `{"type":"file","path":...,"content":...,"agent":...,"project_id":...}`
- Emit compile trigger:
  - `{"type":"compile_signal","project_id":...}`

Files:

- `apps/api/workflow_runner.py`
- `frontend/index.html` (keep or extend listener compatibility)

## 5.3 Editor RAG should be project-aware

Goal: use current project codebase, not global index, for precision edits.

Required in editor:

- Prefer `code_store.search_project(project_id, query, n_results=...)`.
- Fall back to global index only if project collection is empty/unavailable.
- Include retrieved snippets in editor prompt context.

Files:

- `agents/editor/agent.py`
- `utils/vector_store.py` (already has `search_project`)

## 5.4 Persist edits to Chroma and VFS

Goal: ensure edited files are saved and reflected in preview.

Required:

- For each edited file update:
  - stream `"file"` event (frontend stores in IndexedDB)
  - call `code_store.save_single_file(...)`
- Final consistency save:
  - `code_store.save_project_files(...)`

Files:

- `apps/api/workflow_runner.py`
- `apps/api/routes/generate.py` (reference existing pattern)

## 5.5 Sandpack rebuild trigger

Goal: preview always refreshes after edit operation.

Required:

- emit `"compile_signal"` after edit workflow completes file updates
- frontend already calls `vfsCoordinator.handleCompileSignal(project_id)` on compile signal

Files:

- `apps/api/workflow_runner.py`
- `frontend/index.html`
- `frontend/vfs.js` (already supports compile flow)

---

## 6. Implementation Blueprint (Step-by-Step for Coding Agent)

## Step 1: Make memory workflow entry point configurable

Update `graph/workflow.py`:

- Change:
  - `async def create_workflow_with_memory():`
- To:
  - `async def create_workflow_with_memory(entry_point: str = "router"):`
- Replace hardcoded:
  - `workflow.set_entry_point("router")`
- With:
  - `workflow.set_entry_point(entry_point)`

## Step 2: Enforce entry point in wrapper

Update `apps/api/workflow_runner.py`:

- Create memory workflow with passed entry point:
  - `workflow = await create_workflow_with_memory(entry_point=entry_point)`

## Step 3: Align streaming event types with frontend

Update `apps/api/workflow_runner.py`:

- Replace `"file_update"` events with `"file"` payload (same shape as generate route).
- Emit `"compile_signal"` at completion of editor/debug paths when files changed.

## Step 4: Add project-scoped retrieval inside Editor agent

Update `agents/editor/agent.py`:

- Read `project_id = state.get("project_id")`.
- If present and collection has files:
  - use `code_store.search_project(project_id, user_intent, n_results=...)`.
- Append snippets as "project context" to editor prompt.
- Keep fallback to global `VectorStore("codebase_index")`.

## Step 5: Save edited files to Chroma on stream

Update `apps/api/workflow_runner.py` event merge loop:

- On `"files"` updates:
  - stream `"file"`
  - call `code_store.save_single_file(project_id, path, content, agent)`

## Step 6: Batch-save final files for consistency

At finalization in `apps/api/workflow_runner.py`:

- `code_store.save_project_files(project_id, final_files)`

## Step 7: Keep frontend backward compatibility

Optional hardening in `frontend/index.html`:

- support both `"file"` and `"file_update"` during migration window.
- continue compile handling with `"compile_signal"`.

---

## 7. Data Flow (Target, Edit Request)

1. User submits change request.
2. `/api/v1/action` suggests edit route or user directly calls `/api/v1/edit`.
3. Wrapper loads checkpoint state + existing files + project_id.
4. Workflow starts at editor node.
5. Editor pulls targeted context from project Chroma collection.
6. Editor returns modified files.
7. Backend streams `"file"` events and writes each file to Chroma.
8. Backend emits `"compile_signal"`.
9. Frontend writes files to IndexedDB via VFS.
10. Sandpack rebuilds and preview refreshes.
11. Final snapshot metadata/chat persisted in Postgres.

---

## 8. Important Directory Structure and File Map

## Core orchestration

- `graph/state.py`  
  Shared state schema (`CodebaseState`).

- `graph/workflow.py`  
  Node graph and entry-point wiring.

- `graph/router.py`  
  Conditional routing (`route_request`, validation/compiler loops).

## Editor implementation

- `agents/editor/agent.py`  
  Editor logic: prompt assembly, retrieval context, patch merge.

- `agents/editor/prompt.md`  
  Output contract and editing constraints.

## API paths

- `apps/api/routes/action.py`  
  Intent analysis endpoint.

- `apps/api/routes/edit.py`  
  Explicit edit endpoint entry.

- `apps/api/workflow_runner.py`  
  Shared streaming wrapper (used by chat/edit/debug).

- `apps/api/routes/generate.py`  
  Reference implementation for `"file"` + `"compile_signal"` streaming + Chroma writes.

## Chroma and persistence

- `utils/vector_store.py`  
  `CodeStore` (project collections), `search_project`, `save_single_file`, `save_project_files`.

- `memory/project_store.py`  
  Postgres metadata persistence + Chroma load bridge.

- `memory/models.py`  
  SQL models; note `Project.files` is not primary source anymore.

## Frontend VFS / preview

- `frontend/index.html`  
  Stream chunk handling (`file`, `compile_signal`) and UI updates.

- `frontend/vfs.js`  
  IndexedDB store and Sandpack orchestration.

---

## 9. ChromaDB Model (Project Code Storage)

For each project:

- collection name: derived from `project_id` (`utils/vector_store.py`)
- one document per file
- document text: full file content
- metadata:
  - `path`
  - `language`
  - `agent`
  - `project_id`
- id: deterministic hash of `project_id + path`

Implication:

- updates are idempotent per file path
- targeted retrieval can be done per project collection

---

## 10. Acceptance Criteria

1. Edit requests start from Editor deterministically in memory workflow.
2. Editor uses project-scoped Chroma retrieval when `project_id` exists.
3. Edited files stream as `"file"` events (or frontend handles both contracts).
4. Edited files are saved in Chroma collection for that project.
5. `"compile_signal"` is emitted after edits and frontend rebuilds Sandpack preview.
6. Refreshing/reloading project shows edited files from Chroma-backed `/projects/{id}/files`.

---

## 11. Test Plan

## Functional

1. Generate a project.
2. Send edit request: "change hero heading and add pricing section".
3. Verify stream includes `"file"` updates.
4. Verify frontend file explorer updates live.
5. Verify compile signal is received and preview rebuilds.
6. Reload project from history and verify edited files persist.

## Chroma verification

1. Call `/api/v1/debug/chromadb` to verify client and CRUD.
2. Verify `GET /api/v1/projects/{id}/files` returns edited files.
3. Confirm edited file metadata shows latest `agent` where expected.

## Regression

1. Chat-only path still works.
2. Generate path unaffected.
3. Debug path still loops correctly via validator/linker/compiler.

---

## 12. Risks and Mitigations

1. Entry-point mismatch in memory graph  
Mitigation: parameterize `create_workflow_with_memory(entry_point=...)`.

2. Event schema drift between routes  
Mitigation: standardize to `"file"` and `"compile_signal"` across all streaming flows.

3. Retrieval pollution from global index  
Mitigation: prioritize project collection search; global index only fallback.

4. Duplicate writes to Chroma  
Mitigation: keep single-file stream writes + final batch for consistency, avoid extra redundant save paths where possible.

---

## 13. Expected End State

After implementation:

- The Editor becomes a true agentic post-generation modifier.
- It can localize changes using project-specific code retrieval from Chroma.
- All edits propagate consistently through backend state, Chroma, browser IndexedDB, and Sandpack preview.
- The system behaves like a reliable iterative coding workspace, not just one-shot generation.

