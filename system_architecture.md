# Vibe LangGraph Platform - System Architecture

## Table of Contents
1. [System Overview](#system-overview)
2. [High-Level Architecture](#high-level-architecture)
3. [Frontend Architecture](#frontend-architecture)
4. [Backend Architecture](#backend-architecture)
5. [Preview & Serving System](#preview--serving-system)
6. [Storage Architecture](#storage-architecture)
7. [Data Flow & Request Lifecycle](#data-flow--request-lifecycle)
8. [Project Generation Pipeline](#project-generation-pipeline)
9. [File System Organization](#file-system-organization)
10. [Database Schema & Persistence](#database-schema--persistence)
11. [Real-Time Communication](#real-time-communication)
12. [Build & Compilation System](#build--compilation-system)
13. [Security Architecture](#security-architecture)
14. [Deployment Architecture](#deployment-architecture)
15. [Technology Stack](#technology-stack)
16. [System Scalability](#system-scalability)

---

## System Overview

**Vibe LangGraph Platform** is a full-stack, AI-powered code generation system that transforms natural language descriptions into production-ready web applications. The platform consists of three primary components:

1. **Dashboard Frontend**: User interface for project creation and management
2. **FastAPI Backend**: Orchestration server managing AI agents and workflow
3. **Project Preview System**: Dynamic serving of generated applications

### Architecture Philosophy

- **Separation of Concerns**: Dashboard, API, and generated projects are isolated
- **Real-Time Feedback**: Server-Sent Events for live progress updates
- **Dual-State Storage**: Files exist both on disk (for execution) and in database (for versioning)
- **Stateless API**: Each request is self-contained with context passed via state objects
- **Containerized Deployment**: Docker-ready for consistent environments

---

## High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                         USER BROWSER                                 │
│  ┌────────────────┐              ┌──────────────────────┐          │
│  │   Dashboard    │              │  Generated Project   │          │
│  │   (index.html) │              │  Preview (iframe)    │          │
│  └────────┬───────┘              └──────────┬───────────┘          │
└───────────┼──────────────────────────────────┼──────────────────────┘
            │ HTTP/SSE                         │ HTTP
            │                                  │
┌───────────▼──────────────────────────────────▼──────────────────────┐
│                      FASTAPI BACKEND SERVER                          │
│  ┌─────────────────────────────────────────────────────────────────┐│
│  │                    API LAYER (apps/api/)                         ││
│  │  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐       ││
│  │  │  Action  │  │ Generate │  │   Edit   │  │ Projects │       ││
│  │  │  Route   │  │ (Legacy) │  │ (Legacy) │  │  Route   │       ││
│  │  └────┬─────┘  └────┬─────┘  └────┬─────┘  └────┬─────┘       ││
│  └───────┼─────────────┼─────────────┼─────────────┼──────────────┘│
│          │             │             │             │                 │
│  ┌───────▼─────────────▼─────────────▼─────────────▼──────────────┐│
│  │              LANGGRAPH ORCHESTRATION (graph/)                    ││
│  │  ┌──────────────────────────────────────────────────────┐       ││
│  │  │  State Machine (CodebaseState)                       │       ││
│  │  │  • Router → Planner → Assigner → Specialists         │       ││
│  │  │  • Generator → UI Specialist → Validator             │       ││
│  │  │  • Compiler → Debugger → Self-Healing Loop           │       ││
│  │  └──────────────────────────────────────────────────────┘       ││
│  └──────────────────────────────────────────────────────────────────┘│
│                                                                       │
│  ┌──────────────────────────────────────────────────────────────────┐│
│  │                 AGENT LAYER (agents/)                             ││
│  │  18+ Specialized AI Agents powered by Google Gemini 2.0 Flash    ││
│  │  • Guardrail • Planner  • Generator  • Validator  • Compiler    ││
│  │  • Router    • Linker   • UI/SEO Specialists   • Editor • Debugger││
│  └────────────────┬─────────────────────────────────┬───────────────┘│
│                   │                                 │                 │
│         ┌─────────▼─────────┐          ┌──────────▼──────────┐      │
│         │  LLM Interface    │          │  Vector Store       │      │
│         │  (utils/llm.py)   │          │  (ChromaDB)         │      │
│         │  • Gemini API     │          │  • RAG Context      │      │
│         │  • Token Tracking │          │  • Code Patterns    │      │
│         └───────────────────┘          └─────────────────────┘      │
└───────────────────┬───────────────────────────────────┬──────────────┘
                    │                                   │
        ┌───────────▼──────────┐          ┌────────────▼─────────────┐
        │  PostgreSQL Database │          │  File System Storage     │
        │  (Supabase)          │          │  (frontend/p/{id}/)      │
        │  • Projects          │          │  • Source Code           │
        │  • Chat History      │          │  • Built Artifacts       │
        │  • PG Checkpoints    │          │  • Assets (images)       │
        └──────────────────────┘          └──────────────────────────┘
```

---

## Frontend Architecture

### Dashboard UI (frontend/index.html)

The dashboard is a **single-page application** that serves as the primary user interface.

#### Components

```
frontend/
├── index.html              # Main dashboard SPA
│   ├── Header Section      # Navigation & branding
│   ├── Hero Section        # CTA and project creation
│   ├── Projects Grid       # List of generated projects
│   └── Chat Interface      # Conversational interaction
│
└── assets/                 # Static resources
    ├── images/            # UI icons and graphics
    ├── styles/            # CSS files (if separated)
    └── scripts/           # JavaScript modules
```

#### Key Features

1. **Project Creation Form**
   - Text input for natural language descriptions
   - Framework selector (React, Next.js, Express, Fullstack)
   - Submit triggers `/api/v1/generate` POST request

2. **Real-Time Progress Display**
   - Server-Sent Events (SSE) connection
   - Live agent status updates
   - Diagnostic logs streaming
   - Token usage analytics

3. **Projects Gallery**
   - Fetches from `/api/v1/projects` GET endpoint
   - Displays project cards with:
     - Title (derived from user intent)
     - Framework badge
     - Creation timestamp
     - Preview button → Opens generated app in iframe
     - Edit button → Loads project for modifications

4. **Chat Interface**
   - Conversational editing of existing projects
   - Message history display
   - Typing indicators during agent processing

#### Technology Stack

- **Pure HTML/CSS/JavaScript**: No build step for dashboard
- **Fetch API**: For HTTP requests
- **EventSource API**: For SSE streaming
- **CSS Grid/Flexbox**: Responsive layout
- **LocalStorage**: Client-side project ID caching (optional)

#### Styling Approach

- **Glassmorphism**: Backdrop-blur effects on cards
- **Dark Theme**: Black background with vibrant accents
- **Mobile-First**: Responsive design with hamburger menu
- **Animations**: Intersection Observer for reveal effects

---

## Backend Architecture

### FastAPI Server (apps/api/)

The backend is built on **FastAPI** with async/await patterns for high concurrency.

#### Directory Structure

```
apps/api/
├── main.py                 # Application entry point
│   ├── App initialization
│   ├── CORS middleware
│   ├── Static file serving
│   ├── Route registration
│   └── Database startup
│
├── deps.py                 # Dependency injection
│   └── get_project_store()  # ProjectStore singleton
│
└── routes/                 # API endpoints
    ├── action.py           # POST /api/v1/action (Unified)
    ├── generate.py         # POST /api/v1/generate (Legacy)
    ├── edit.py            # POST /api/v1/edit (Legacy)
    ├── validate.py        # POST /api/v1/validate
    └── report.py          # GET /api/v1/projects/{id}
```

#### Core Endpoints

##### 1. POST /api/v1/generate
**Purpose**: Create or modify projects via natural language

**Request**:
```json
{
  "intent": "Create a luxury e-commerce store",
  "project_id": "uuid-or-null"
}
```

**Response**: Server-Sent Events stream
```
event: status
data: {"type": "status", "name": "planner", "content": "🛸 Architect: Designing blueprint..."}

event: reasoning
data: {"type": "reasoning", "agent": "planner", "content": "Brand tone: Luxury..."}

event: console
data: {"type": "console", "content": "[VALIDATOR] Running diagnostics..."}

event: result
data: {"type": "result", "data": {...}, "project_id": "abc-123"}
```

**Flow**:
1. Validate input (intent not empty)
2. Check for greeting fast-path (skip LLM for simple "hi")
3. Load existing project state if `project_id` provided
4. Initialize `CodebaseState`
5. Save early snapshot to database
6. Stream workflow execution via LangGraph
7. Accumulate state updates (files, tokens, diagnostics)
8. Persist final snapshot
9. Add chat message to history
10. Return complete project data

##### 2. GET /api/v1/projects
**Purpose**: List all generated projects

**Response**:
```json
[
  {
    "id": "uuid",
    "user_intent": "Create a blog",
    "framework": "react",
    "status": "completed",
    "total_tokens": 15420,
    "created_at": "2025-02-05T10:30:00Z",
    "updated_at": "2025-02-05T10:35:00Z"
  }
]
```

##### 3. GET /api/v1/projects/{project_id}/messages
**Purpose**: Retrieve chat history for a project

**Response**:
```json
[
  {
    "id": "msg-1",
    "role": "user",
    "content": "Create a blog",
    "created_at": "2025-02-05T10:30:00Z"
  },
  {
    "id": "msg-2",
    "role": "assistant",
    "content": "I've created a premium blog...",
    "created_at": "2025-02-05T10:35:00Z"
  }
]
```

##### 4. POST /api/v1/edit
**Purpose**: Make incremental modifications to existing projects

**Request**:
```json
{
  "project_id": "uuid",
  "instruction": "Change the header color to blue"
}
```

**Note**: Currently stubbed, routes to same workflow as generate

#### Middleware & Configuration

**CORS Middleware** (main.py:11-17):
```python
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],        # Allow all origins (restrictable in production)
    allow_credentials=True,
    allow_methods=["*"],        # GET, POST, OPTIONS, etc.
    allow_headers=["*"],        # Accept any headers
)
```

**MIME Type Configuration** (main.py:24-26):
```python
mimetypes.add_type('application/javascript', '.js')
mimetypes.add_type('application/javascript', '.jsx')
```
Ensures proper content-type headers for generated JavaScript files.

#### Static File Serving

**Dashboard Serving** (main.py:39-43):
```python
# Mount entire frontend directory
app.mount("/static", StaticFiles(directory=FRONTEND_DIR, html=True))

@app.get("/")
async def root():
    return FileResponse(os.path.join(FRONTEND_DIR, 'index.html'))
```

**Project Files Serving**: See [Preview & Serving System](#preview--serving-system)

---

## Preview & Serving System

### Dynamic Project Serving

The system serves generated projects with **priority-based file resolution** to handle both source and built files.

#### Serving Logic (main.py:46-80)

```python
@app.get("/static/p/{project_id}/{file_path:path}")
async def serve_project_files(project_id: str, file_path: str):
    # Security: Prevent directory traversal
    if ".." in file_path:
        raise HTTPException(status_code=400, detail="Invalid path")

    project_root = os.path.join(PROJECTS_DIR, project_id)

    # PRIORITY 1: Built app (dist/)
    dist_path = os.path.join(project_root, "dist", file_path)
    if os.path.exists(dist_path) and os.path.isfile(dist_path):
        return FileResponse(dist_path)

    # PRIORITY 2: Source files
    src_path = os.path.join(project_root, file_path)
    if os.path.exists(src_path) and os.path.isfile(src_path):
        return FileResponse(src_path)

    # PRIORITY 3: SPA Fallback (for client-side routes)
    filename = os.path.basename(file_path)
    if "." not in filename:  # Likely a route, not a file
        dist_index = os.path.join(project_root, "dist", "index.html")
        if os.path.exists(dist_index):
            return FileResponse(dist_index)

        root_index = os.path.join(project_root, "index.html")
        if os.path.exists(root_index):
            return FileResponse(root_index)

    raise HTTPException(status_code=404, detail="File not found")
```

#### Priority Resolution Strategy

1. **Built Artifacts First**: Serve from `dist/` if available (production-optimized)
2. **Source Files Second**: Serve raw source files if `dist/` doesn't exist (development mode)
3. **SPA Fallback Third**: Serve `index.html` for client-side routes (e.g., `/about`)

This strategy enables:
- ✅ Seamless development → production transition
- ✅ Client-side routing support
- ✅ Hot module replacement during development

#### Preview Integration

**Dashboard Embedding**:
```html
<!-- frontend/index.html -->
<iframe
  id="project-preview"
  src="/static/p/{project_id}/index.html"
  sandbox="allow-scripts allow-same-origin"
  width="100%"
  height="600px">
</iframe>
```

**Security Sandbox**:
- `allow-scripts`: Enable JavaScript execution
- `allow-same-origin`: Allow fetch requests to same origin
- Prevents: Top-level navigation, popups, form submissions

---

## Storage Architecture

### Dual-State Storage Pattern

The platform uses a **hybrid storage model** combining filesystem and database:

```
┌──────────────────────────────────────────────────────────────────┐
│                       GENERATED PROJECT                           │
├──────────────────────────────────────────────────────────────────┤
│                                                                   │
│  ┌─────────────────────┐           ┌──────────────────────────┐ │
│  │   DISK STORAGE      │           │   DATABASE STORAGE       │ │
│  │  (frontend/p/{id})  │           │   (PostgreSQL)           │ │
│  ├─────────────────────┤           ├──────────────────────────┤ │
│  │ • Source files      │◄─────────►│ • Project metadata       │ │
│  │ • Built artifacts   │  Sync     │ • Files snapshot         │ │
│  │ • Assets (images)   │           │ • Chat history           │ │
│  │ • node_modules      │           │ • Token usage            │ │
│  │ • dist/             │           │ • Design tokens          │ │
│  └─────────────────────┘           └──────────────────────────┘ │
│         ▲                                     ▲                  │
│         │                                     │                  │
│         │ Write                   Read/Write │                  │
│         │                                     │                  │
│  ┌──────┴─────────────────────────────────────┴───────────────┐ │
│  │              STORAGE COORDINATOR                            │ │
│  │               (ProjectStore)                                │ │
│  │  • save_snapshot()    - Persists to DB                      │ │
│  │  • get_latest()       - Reads from disk + DB (merges)       │ │
│  │  • Active Sync        - Disk takes precedence on read       │ │
│  └─────────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────┘
```

### Why Dual Storage?

| Aspect | Disk Storage | Database Storage |
|--------|-------------|------------------|
| **Purpose** | Execution & Building | Versioning & History |
| **Performance** | Fast I/O for npm/Vite | Slower, optimized for queries |
| **Persistence** | Ephemeral (can be rebuilt) | Permanent (full audit trail) |
| **Accessibility** | Direct file system access | Requires SQL queries |
| **Use Cases** | • npm install<br>• Vite build<br>• Preview serving | • Project history<br>• Chat logs<br>• Token analytics |

### Storage Coordinator (memory/project_store.py)

#### save_snapshot()
**When**: After every workflow completion
**What**: Persists complete `CodebaseState` to database

```python
await store.save_snapshot(
    user_intent="Create a blog",
    state={
        "files": {...},              # All file contents
        "design_tokens": {...},      # Visual configuration
        "total_tokens": 15420,       # Cost tracking
        "framework": "react",
        # ... (all state fields)
    },
    project_id="abc-123"
)
```

**Database Impact**:
- Creates new `Project` row if `project_id` is new
- Updates existing `Project` row if `project_id` exists
- Updates `updated_at` timestamp automatically (via trigger)

#### get_latest() - Active Sync
**When**: Loading existing project for editing
**What**: Merges disk files with database state

```python
project_data = await store.get_latest("abc-123")
# Returns:
{
    "files": {/* disk files merged with DB files */},
    "design_tokens": {...},
    "plan_summary": "...",
    # ... (all fields)
}
```

**Merge Strategy**:
1. Load project from database
2. Walk `frontend/p/{project_id}/` directory tree
3. Read all text files (skip binaries: .png, .woff, node_modules)
4. **Disk files override DB files** (captures manual edits)
5. Return merged state

**Why Disk Precedence?**
- User might manually edit files via VSCode
- Allows external tools (ESLint, Prettier) to modify code
- System respects human overrides

---

## Data Flow & Request Lifecycle

### New Project Generation Flow

```
┌─────────┐
│  USER   │
└────┬────┘
     │ 1. Submit: "Create a luxury blog"
     ▼
┌─────────────────────────────────────────────────────────────┐
│                    FRONTEND (Dashboard)                      │
│  • Validate input (not empty)                               │
│  • Show loading spinner                                     │
│  • Open SSE connection to /api/v1/generate                  │
└────┬────────────────────────────────────────────────────────┘
     │ 2. POST /api/v1/generate
     ▼
┌─────────────────────────────────────────────────────────────┐
│                  BACKEND (FastAPI)                           │
│  • Parse request body                                       │
│  • Generate project_id (UUID)                               │
│  • Initialize CodebaseState                                 │
│  • Save early snapshot to DB                                │
└────┬────────────────────────────────────────────────────────┘
     │ 3. Start LangGraph Workflow
     ▼
┌─────────────────────────────────────────────────────────────┐
│              LANGGRAPH ORCHESTRATION                         │
│  ┌──────────────────────────────────────────────────────┐  │
│  │ Router → Planner → Assigner → Seeker → Copywriter   │  │
│  │    ↓                                                  │  │
│  │ Fetch Images → Image Generator → Generator           │  │
│  │    ↓                                                  │  │
│  │ UI Specialist → SEO Specialist → Linker              │  │
│  │    ↓                                                  │  │
│  │ Validator ─┬─► [PASS] ─► Compiler ─► [SUCCESS]      │  │
│  │            │                                          │  │
│  │            └─► [FAIL] ─► Debugger ─► [RETRY]         │  │
│  └──────────────────────────────────────────────────────┘  │
│                                                             │
│  • Each agent updates CodebaseState                        │
│  • State flows through graph edges                         │
│  • Events streamed back to frontend                        │
└────┬────────────────────────────────────────────────────────┘
     │ 4. Stream Progress (SSE)
     ▼
┌─────────────────────────────────────────────────────────────┐
│                    FRONTEND (Dashboard)                      │
│  • Display agent status: "🛸 Architect: Designing..."      │
│  • Show reasoning logs                                      │
│  • Update progress bar                                      │
│  • Display diagnostic errors (if any)                       │
└────┬────────────────────────────────────────────────────────┘
     │ 5. Workflow Completes
     ▼
┌─────────────────────────────────────────────────────────────┐
│                  BACKEND (FastAPI)                           │
│  • Accumulate final state                                   │
│  • Save snapshot to DB (with all files)                     │
│  • Write files to disk: frontend/p/{project_id}/            │
│  • Add chat messages (user + assistant)                     │
│  • Return final result                                      │
└────┬────────────────────────────────────────────────────────┘
     │ 6. Final Result (SSE event)
     ▼
┌─────────────────────────────────────────────────────────────┐
│                    FRONTEND (Dashboard)                      │
│  • Parse result data                                        │
│  • Display success message                                  │
│  • Show token usage analytics                               │
│  • Render "Preview Project" button                          │
│  • Close SSE connection                                     │
└────┬────────────────────────────────────────────────────────┘
     │ 7. User clicks "Preview"
     ▼
┌─────────────────────────────────────────────────────────────┐
│                 PREVIEW SYSTEM                               │
│  • Open iframe: /static/p/{project_id}/index.html           │
│  • Backend serves from frontend/p/{project_id}/dist/        │
│  • Generated React app loads in iframe                      │
└─────────────────────────────────────────────────────────────┘
```

### Editing Existing Project Flow

```
┌─────────┐
│  USER   │
└────┬────┘
     │ 1. "Change header to blue"
     ▼
┌─────────────────────────────────────────────────────────────┐
│                    FRONTEND                                  │
│  • Load project from list                                   │
│  • Submit edit request with project_id                      │
└────┬────────────────────────────────────────────────────────┘
     │ 2. POST /api/v1/generate (with project_id)
     ▼
┌─────────────────────────────────────────────────────────────┐
│                  BACKEND                                     │
│  • get_latest(project_id) → Load from DB + disk             │
│  • Merge existing files, design_tokens, history             │
│  • Add new user message to history                          │
│  • Initialize state with existing context                   │
└────┬────────────────────────────────────────────────────────┘
     │ 3. Router classifies as "edit"
     ▼
┌─────────────────────────────────────────────────────────────┐
│              LANGGRAPH (Edit Path)                           │
│  Router → Editor → Linker → Validator → Compiler            │
│                                                              │
│  • Editor: Applies minimal diffs                            │
│  • Linker: Verifies imports still valid                     │
│  • Validator: Checks structural integrity                   │
│  • Compiler: Rebuilds project                               │
└────┬────────────────────────────────────────────────────────┘
     │ 4. Files updated on disk
     ▼
┌─────────────────────────────────────────────────────────────┐
│                  FILE SYSTEM                                 │
│  • Overwrite modified files                                 │
│  • Preserve unchanged files                                 │
│  • Re-run: npm run build                                    │
└────┬────────────────────────────────────────────────────────┘
     │ 5. Preview auto-refreshes
     ▼
┌─────────────────────────────────────────────────────────────┐
│                    FRONTEND                                  │
│  • Iframe reloads automatically (if watching)               │
│  • User sees updated app with blue header                   │
└─────────────────────────────────────────────────────────────┘
```

---

## Project Generation Pipeline

### File Lifecycle

```
┌─────────────────────────────────────────────────────────────────┐
│                     GENERATION PHASES                            │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  PHASE 1: PLANNING                                              │
│  ┌────────────────────────────────────────────────────────┐    │
│  │ Planner Agent                                           │    │
│  │ • Defines file structure: ["src/App.jsx", "index.html"]│    │
│  │ • Creates design tokens: {colors, fonts, spacing}      │    │
│  │ • Generates mock data: {users: [...]}                  │    │
│  └────────────┬───────────────────────────────────────────┘    │
│               │                                                  │
│               ▼                                                  │
│  PHASE 2: CONTENT GENERATION                                    │
│  ┌────────────────────────────────────────────────────────┐    │
│  │ Copywriter Agent                                        │    │
│  │ • Headlines: "Luxury Blog Experience"                  │    │
│  │ • CTAs: "Start Reading"                                │    │
│  │ • Body text: Feature descriptions                      │    │
│  └────────────┬───────────────────────────────────────────┘    │
│               │                                                  │
│               ▼                                                  │
│  PHASE 3: ASSET PREPARATION                                     │
│  ┌────────────────────────────────────────────────────────┐    │
│  │ Image Generator + Fetch Images                         │    │
│  │ • Download: assets/hero.jpg from Unsplash             │    │
│  │ • Generate: assets/logo.png via AI prompt              │    │
│  └────────────┬───────────────────────────────────────────┘    │
│               │                                                  │
│               ▼                                                  │
│  PHASE 4: CODE IMPLEMENTATION                                   │
│  ┌────────────────────────────────────────────────────────┐    │
│  │ Generator Agent                                         │    │
│  │ • Creates all files from plan                          │    │
│  │ • Writes to: CodebaseState["files"]                    │    │
│  │ • Injects design tokens into code                      │    │
│  │ • Embeds mock data                                     │    │
│  └────────────┬───────────────────────────────────────────┘    │
│               │                                                  │
│               ▼                                                  │
│  PHASE 5: VISUAL POLISH                                         │
│  ┌────────────────────────────────────────────────────────┐    │
│  │ UI Specialist Agent                                     │    │
│  │ • Adds glassmorphism effects                           │    │
│  │ • Injects Framer Motion animations                     │    │
│  │ • Refines Tailwind classes                             │    │
│  └────────────┬───────────────────────────────────────────┘    │
│               │                                                  │
│               ▼                                                  │
│  PHASE 6: OPTIMIZATION                                          │
│  ┌────────────────────────────────────────────────────────┐    │
│  │ SEO Specialist + Linker                                │    │
│  │ • Adds meta tags                                       │    │
│  │ • Optimizes performance hints                          │    │
│  │ • Fixes import paths                                   │    │
│  └────────────┬───────────────────────────────────────────┘    │
│               │                                                  │
│               ▼                                                  │
│  PHASE 7: QUALITY ASSURANCE                                     │
│  ┌────────────────────────────────────────────────────────┐    │
│  │ Validator Agent                                         │    │
│  │ • Check structural integrity                           │    │
│  │ • Verify import integrity                              │    │
│  │ • Detect duplicate declarations                        │    │
│  │ • [PASS] → Continue  [FAIL] → Debugger                 │    │
│  └────────────┬───────────────────────────────────────────┘    │
│               │                                                  │
│               ▼                                                  │
│  PHASE 8: DISK PERSISTENCE                                      │
│  ┌────────────────────────────────────────────────────────┐    │
│  │ File System Write                                       │    │
│  │ • Create: frontend/p/{project_id}/                     │    │
│  │ • Write: All files from CodebaseState["files"]        │    │
│  │ • Structure:                                           │    │
│  │   - package.json                                       │    │
│  │   - index.html                                         │    │
│  │   - src/App.jsx                                        │    │
│  │   - src/components/Header.jsx                          │    │
│  │   - assets/hero.jpg                                    │    │
│  └────────────┬───────────────────────────────────────────┘    │
│               │                                                  │
│               ▼                                                  │
│  PHASE 9: BUILD COMPILATION                                     │
│  ┌────────────────────────────────────────────────────────┐    │
│  │ Compiler Agent (Multi-Phase)                           │    │
│  │ 1. npm install    → Install dependencies               │    │
│  │ 2. npm run build  → Build optimized bundle             │    │
│  │ 3. npm run dev    → Verify runtime startup (10s)       │    │
│  │ 4. npm test       → Run automated tests                │    │
│  │ • [SUCCESS] → Complete                                 │    │
│  │ • [ERROR] → Debugger → Fix → Retry                     │    │
│  └────────────┬───────────────────────────────────────────┘    │
│               │                                                  │
│               ▼                                                  │
│  PHASE 10: FINALIZATION                                         │
│  ┌────────────────────────────────────────────────────────┐    │
│  │ Database + Response                                     │    │
│  │ • Save final snapshot to PostgreSQL                    │    │
│  │ • Add chat messages to history                         │    │
│  │ • Calculate token costs                                │    │
│  │ • Stream "result" event to frontend                    │    │
│  └────────────────────────────────────────────────────────┘    │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

---

## File System Organization

### Project Hub Structure

```
frontend/
├── index.html                      # Dashboard UI
├── assets/                         # Dashboard assets
│   └── images/
└── p/                             # Generated projects root
    ├── {project-1-uuid}/          # Isolated project directory
    │   ├── package.json           # Dependencies
    │   ├── package-lock.json      # Lock file
    │   ├── index.html             # SPA entry point
    │   ├── vite.config.js         # Build config
    │   ├── tailwind.config.js     # Theme config
    │   ├── postcss.config.js      # CSS processing
    │   ├── .gitignore             # Version control rules
    │   ├── README.md              # Project documentation
    │   │
    │   ├── src/                   # Source code
    │   │   ├── index.jsx          # React mount point
    │   │   ├── App.jsx            # Root component + Router
    │   │   ├── index.css          # Global Tailwind imports
    │   │   │
    │   │   ├── components/        # Reusable components
    │   │   │   ├── Header.jsx
    │   │   │   ├── Footer.jsx
    │   │   │   ├── Button.jsx
    │   │   │   └── Card.jsx
    │   │   │
    │   │   ├── pages/             # Route pages
    │   │   │   ├── Home.jsx
    │   │   │   ├── About.jsx
    │   │   │   └── Contact.jsx
    │   │   │
    │   │   ├── hooks/             # Custom React hooks
    │   │   │   └── useTheme.js
    │   │   │
    │   │   └── services/          # API integrations
    │   │       └── api.js
    │   │
    │   ├── public/                # Static assets (served as-is)
    │   │   └── favicon.ico
    │   │
    │   ├── assets/                # Project-specific assets
    │   │   ├── hero.jpg
    │   │   ├── logo.png
    │   │   └── fonts/
    │   │
    │   ├── node_modules/          # Installed packages (gitignored)
    │   │   └── [dependencies]
    │   │
    │   └── dist/                  # Build output (generated by Vite)
    │       ├── index.html         # Optimized HTML
    │       ├── assets/
    │       │   ├── index-[hash].js    # Bundled JS
    │       │   └── index-[hash].css   # Bundled CSS
    │       └── [other assets]
    │
    ├── {project-2-uuid}/          # Another project
    │   └── [same structure]
    │
    └── {project-3-uuid}/
        └── [same structure]
```

### Path Enforcement Rules

**Root-Level Files (No src/ prefix)**:
- `package.json`
- `vite.config.js`
- `tailwind.config.js`
- `postcss.config.js`
- `index.html`
- `.gitignore`
- `README.md`
- `.env`
- `Dockerfile`
- `docker-compose.yml`

**Source Files (Must have src/ prefix)**:
- All `.jsx`, `.js`, `.tsx`, `.ts` files (except configs)
- All `.css` files (except root-level globals)
- Component files
- Page files
- Hook files
- Service files

**Special Cases**:
- `public/` folder: Served as-is by Vite
- `assets/` folder: Project-specific images/fonts
- `node_modules/`: Never committed to git
- `dist/`: Build output, regenerated on each build

---

## Database Schema & Persistence

### PostgreSQL Schema

```sql
-- Projects Table
CREATE TABLE project (
    id VARCHAR PRIMARY KEY,                  -- UUID
    user_intent VARCHAR NOT NULL,            -- Original user request
    description TEXT,                        -- Auto-generated summary
    framework VARCHAR DEFAULT 'vanilla',     -- react | nextjs | express | fullstack
    status VARCHAR DEFAULT 'draft',          -- draft | generating | completed | error

    -- State Snapshot (JSONB for flexible schema)
    files JSONB DEFAULT '{}'::jsonb,         -- All file contents
    dependency_graph JSONB DEFAULT '{}'::jsonb,
    reasoning TEXT,                          -- Architect's reasoning
    plan_summary TEXT,                       -- High-level plan
    design_tokens JSONB DEFAULT '{}'::jsonb, -- Colors, fonts, spacing
    mock_data JSONB DEFAULT '{}'::jsonb,     -- Generated datasets
    copy_data JSONB DEFAULT '{}'::jsonb,     -- Copywriting content
    seo_report JSONB DEFAULT '{}'::jsonb,    -- Performance metrics
    images_to_generate JSONB DEFAULT '[]'::jsonb,

    -- Analytics
    total_tokens INTEGER DEFAULT 0,          -- Total LLM tokens used
    token_usage JSONB DEFAULT '{}'::jsonb,   -- Per-agent breakdown

    -- Timestamps
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Chat Messages Table
CREATE TABLE chat_message (
    id VARCHAR PRIMARY KEY,                  -- UUID
    project_id VARCHAR NOT NULL,             -- Foreign key to project
    role VARCHAR NOT NULL,                   -- user | assistant | system
    content TEXT NOT NULL,                   -- Message text
    created_at TIMESTAMP DEFAULT NOW(),

    CONSTRAINT fk_project FOREIGN KEY (project_id)
        REFERENCES project(id) ON DELETE CASCADE
);

-- Generation Logs Table (Optional)
CREATE TABLE generation_log (
    id VARCHAR PRIMARY KEY,                  -- UUID
    project_id VARCHAR NOT NULL,             -- Foreign key to project
    agent_name VARCHAR NOT NULL,             -- planner | generator | validator | etc.
    step_name VARCHAR NOT NULL,              -- planning_complete | generation_complete | etc.
    content TEXT,                            -- JSON or text log data
    created_at TIMESTAMP DEFAULT NOW(),

    CONSTRAINT fk_project_log FOREIGN KEY (project_id)
        REFERENCES project(id) ON DELETE CASCADE
);

-- Indexes
CREATE INDEX idx_project_user_intent ON project(user_intent);
CREATE INDEX idx_chat_message_project_id ON chat_message(project_id);
CREATE INDEX idx_generation_log_project_id ON generation_log(project_id);

-- Trigger for auto-updating updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_project_updated_at
BEFORE UPDATE ON project
FOR EACH ROW
EXECUTE PROCEDURE update_updated_at_column();
```

### Query Patterns

**Fetch All Projects**:
```sql
SELECT id, user_intent, framework, status, total_tokens, created_at
FROM project
ORDER BY created_at DESC;
```

**Load Project with Chat History**:
```sql
-- Project data
SELECT * FROM project WHERE id = $1;

-- Chat history
SELECT * FROM chat_message
WHERE project_id = $1
ORDER BY created_at ASC;
```

**Token Analytics**:
```sql
SELECT
    SUM(total_tokens) as total_tokens,
    AVG(total_tokens) as avg_tokens_per_project,
    COUNT(*) as total_projects
FROM project
WHERE status = 'completed';
```

---

## Real-Time Communication

### Server-Sent Events (SSE) Architecture

SSE provides **unidirectional streaming** from server to client, ideal for progress updates.

#### Why SSE over WebSockets?

| Feature | SSE | WebSockets |
|---------|-----|------------|
| **Direction** | Server → Client | Bidirectional |
| **Protocol** | HTTP/1.1 | WebSocket protocol |
| **Reconnection** | Automatic | Manual implementation |
| **Complexity** | Simple (EventSource API) | Complex (socket management) |
| **Use Case** | Progress updates, logs | Real-time chat, gaming |

For this platform, **SSE is sufficient** because:
- Client only needs to receive updates
- No need for client → server real-time messaging
- Automatic reconnection on network drops

#### SSE Implementation (generate.py:114-296)

**Server Side (FastAPI)**:
```python
async def stream_generator():
    async for event in workflow.astream(initial_state):
        for node_name, update in event.items():
            # Stream status
            yield json.dumps({
                "type": "status",
                "name": node_name,
                "content": NODE_NAMES[node_name]
            }) + "\n"

            # Stream reasoning
            if "reasoning" in update:
                yield json.dumps({
                    "type": "reasoning",
                    "agent": node_name,
                    "content": update["reasoning"]
                }) + "\n"

            # Stream diagnostics
            if "diagnostic_report" in update:
                yield json.dumps({
                    "type": "console",
                    "content": update["diagnostic_report"]
                }) + "\n"

    # Final result
    yield json.dumps({
        "type": "result",
        "data": final_state
    }) + "\n"

return StreamingResponse(stream_generator(), media_type="application/x-ndjson")
```

**Client Side (JavaScript)**:
```javascript
// frontend/index.html
const eventSource = new EventSource('/api/v1/generate');

eventSource.onmessage = (event) => {
    const data = JSON.parse(event.data);

    switch(data.type) {
        case 'status':
            updateStatusDisplay(data.name, data.content);
            break;
        case 'reasoning':
            appendReasoningLog(data.agent, data.content);
            break;
        case 'console':
            appendConsoleLog(data.content);
            break;
        case 'result':
            displayFinalResult(data.data);
            eventSource.close();  // Close connection
            break;
    }
};

eventSource.onerror = (error) => {
    console.error('SSE Error:', error);
    eventSource.close();
};
```

#### Event Types

1. **status**: Agent transition notifications
   ```json
   {
     "type": "status",
     "name": "planner",
     "content": "🛸 Architect: Designing the blueprint...",
     "project_id": "abc-123"
   }
   ```

2. **reasoning**: Architectural explanations
   ```json
   {
     "type": "reasoning",
     "agent": "planner",
     "content": "Brand tone: Luxury. Using glassmorphism...",
     "project_id": "abc-123"
   }
   ```

3. **console**: Diagnostic logs
   ```json
   {
     "type": "console",
     "content": "[VALIDATOR] Running structural integrity checks...",
     "source": "validator",
     "project_id": "abc-123"
   }
   ```

4. **result**: Final project data
   ```json
   {
     "type": "result",
     "data": {
       "files": {...},
       "total_tokens": 15420,
       "project_id": "abc-123",
       "assistant_response": "## 🧠 Architect Reasoning\n..."
     },
     "project_id": "abc-123"
   }
   ```

---

## Build & Compilation System

### Multi-Phase Build Pipeline

The Compiler Agent executes a **4-phase build pipeline** to ensure generated code is production-ready.

```
┌──────────────────────────────────────────────────────────────┐
│                    COMPILATION PHASES                         │
├──────────────────────────────────────────────────────────────┤
│                                                               │
│  PHASE 1: INSTALL                                            │
│  ┌────────────────────────────────────────────────────────┐ │
│  │ Command: npm install --no-audit --no-fund              │ │
│  │ Purpose: Install dependencies from package.json        │ │
│  │ Optimization: Skip if node_modules/ exists             │ │
│  │ Failure: Invalid package.json or network error         │ │
│  │ Duration: ~30-60 seconds                                │ │
│  └────────────┬───────────────────────────────────────────┘ │
│               │ [SUCCESS]                                    │
│               ▼                                              │
│  PHASE 2: BUILD                                              │
│  ┌────────────────────────────────────────────────────────┐ │
│  │ Command: npm run build                                 │ │
│  │ Purpose: Bundle + optimize for production              │ │
│  │ Tool: Vite (React projects)                            │ │
│  │ Output: dist/ directory                                │ │
│  │ Auto-Fixes:                                            │ │
│  │   • Missing index.css → Create with Tailwind imports  │ │
│  │   • Missing @vitejs/plugin-react → Install it         │ │
│  │ Failure: Syntax errors, missing imports, config issues│ │
│  │ Duration: ~10-30 seconds                                │ │
│  └────────────┬───────────────────────────────────────────┘ │
│               │ [SUCCESS]                                    │
│               ▼                                              │
│  PHASE 3: DEV CHECK                                          │
│  ┌────────────────────────────────────────────────────────┐ │
│  │ Command: npm run dev (10s timeout)                     │ │
│  │ Purpose: Verify runtime startup (no immediate crashes)│ │
│  │ Success: Server starts without throwing errors         │ │
│  │ Failure: Runtime errors (missing context, bad mounts) │ │
│  │ Duration: 10 seconds                                    │ │
│  └────────────┬───────────────────────────────────────────┘ │
│               │ [SUCCESS]                                    │
│               ▼                                              │
│  PHASE 4: TEST                                               │
│  ┌────────────────────────────────────────────────────────┐ │
│  │ Command: npm test                                      │ │
│  │ Purpose: Run automated smoke tests                     │ │
│  │ Tool: Vitest (if configured)                           │ │
│  │ Skip: If no "test" script in package.json              │ │
│  │ Failure: Test failures (component crashes)             │ │
│  │ Duration: ~5-15 seconds                                 │ │
│  └────────────┬───────────────────────────────────────────┘ │
│               │ [SUCCESS]                                    │
│               ▼                                              │
│  ✅ BUILD COMPLETE                                          │
│                                                               │
└──────────────────────────────────────────────────────────────┘
```

### Auto-Fix Mechanisms

#### 1. Missing index.css
**Error**: `Could not resolve "./index.css"`
**Fix**:
```javascript
const css_content = `
@tailwind base;
@tailwind components;
@tailwind utilities;

html, body {
  height: 100%;
  width: 100%;
  overflow-x: hidden;
}
`;

fs.writeFileSync('src/index.css', css_content);
```

#### 2. Missing @vitejs/plugin-react
**Error**: `ERR_MODULE_NOT_FOUND: @vitejs/plugin-react`
**Fix**:
```bash
npm install @vitejs/plugin-react --save-dev
```

#### 3. Missing React Import
**Error**: `'React' is not defined`
**Fix**:
```javascript
// Prepend to App.jsx
"import React from 'react';\n" + existing_content
```

#### 4. Incorrect Script Paths
**Error**: Script tag uses absolute path `/src/index.jsx`
**Fix**:
```javascript
// Normalize to relative path
content = content.replace('src="/src/index.jsx"', 'src="./src/index.jsx"');
```

### Build Error Handling

When a phase fails, the system:
1. **Categorizes Error**: MISSING_FILE, SYNTAX_ERROR, or BUILD_FAILURE
2. **Routes to Debugger**: If retry count < 3
3. **Routes to Editor**: If retry count 3-15 (escalation)
4. **Graceful Exit**: If retry count > 15 (failsafe)

---

## Security Architecture

### Input Validation

**User Intent Sanitization**:
- Maximum length: 5000 characters
- No script injection (client-side validation)
- SQL injection prevention via parameterized queries (SQLModel)

**Path Traversal Prevention** (main.py:54-55):
```python
if ".." in file_path:
    raise HTTPException(status_code=400, detail="Invalid path")
```

### Sandbox Isolation

**Project Isolation**:
- Each project in separate directory: `frontend/p/{uuid}/`
- UUIDs prevent guessing other project IDs
- No shared state between projects

**Preview Sandbox** (iframe):
```html
<iframe
  sandbox="allow-scripts allow-same-origin"
  src="/static/p/{project_id}/index.html">
</iframe>
```
- `allow-scripts`: Enable JavaScript
- `allow-same-origin`: Allow fetch to same domain
- **Blocks**: Top-level navigation, popups, forms to external domains

### API Key Security

**Environment Variables**:
- API keys stored in `.env` (gitignored)
- Never exposed to frontend
- Backend-only LLM calls

**Rate Limiting** (Future):
- Token bucket algorithm
- Per-IP limits: 10 requests/minute
- Per-user limits: 100 projects/day

### Database Security

**Connection Security**:
- PostgreSQL with SSL/TLS (Supabase)
- Connection pooling with prepared statements disabled (Supabase requirement)
- Async engine with connection recycling

**Query Safety**:
- SQLModel ORM prevents SQL injection
- Parameterized queries only
- No raw SQL execution from user input

---

## Deployment Architecture

### Docker Containerization

```yaml
# docker-compose.yml
version: '3.8'

services:
  backend:
    build: .
    ports:
      - "8000:8000"
    environment:
      - GOOGLE_API_KEY=${GOOGLE_API_KEY}
      - DATABASE_URL=${DATABASE_URL}
    volumes:
      - ./frontend:/app/frontend  # Mount project hub
    command: uvicorn apps.api.main:app --host 0.0.0.0 --port 8000
```

### Production Deployment Checklist

1. **Environment Configuration**
   - Set `DATABASE_URL` to production PostgreSQL
   - Rotate `GOOGLE_API_KEY` with production quota
   - Configure CORS `allow_origins` to specific domains

2. **Database Migration**
   ```bash
   python -c "import asyncio; from utils.db import init_db; asyncio.run(init_db())"
   ```

3. **Static File Serving**
   - Nginx reverse proxy for FastAPI
   - Serve `frontend/` as static files
   - CDN for `frontend/p/{id}/dist/` (optional)

4. **Process Management**
   - Gunicorn with Uvicorn workers
   - Supervisor or systemd for auto-restart
   - Health check endpoint: `/api/v1/health` (add if needed)

5. **Monitoring**
   - Log aggregation (ELK stack)
   - Token usage tracking (PostgreSQL queries)
   - Error tracking (Sentry)

### Scaling Considerations

**Horizontal Scaling**:
- Stateless API design enables multiple backend instances
- Load balancer (Nginx/HAProxy) for request distribution
- Shared PostgreSQL database (connection pooling)

**Vertical Scaling**:
- LLM calls are CPU-bound (Gemini API)
- Database queries are I/O-bound (async mitigates)
- File writes are I/O-bound (use NFS for shared storage)

**Optimization Opportunities**:
- **Caching**: Redis for project metadata
- **CDN**: Serve `dist/` files from edge locations
- **Async Tasks**: Celery for long-running compilations
- **WebSockets**: Replace SSE for lower latency (if needed)

---

## Technology Stack

### Backend Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| **Web Framework** | FastAPI 0.109+ | Async REST API with OpenAPI docs |
| **Orchestration** | LangGraph 0.0.10+ | State machine for agent workflow |
| **LLM Integration** | LangChain 0.3+ | Agent abstractions & message handling |
| **LLM Provider** | Google Gemini 2.0 Flash | Code generation & reasoning |
| **Database ORM** | SQLModel 0.0.14+ | Async PostgreSQL with Pydantic models |
| **Database Driver** | asyncpg 0.29+ | Async PostgreSQL driver |
| **Vector Store** | ChromaDB 0.4.22+ | RAG context retrieval |
| **Environment** | python-dotenv 1.0+ | Configuration management |
| **Validation** | Pydantic 2.0+ | Request/response schemas |
| **HTTP Client** | httpx 0.26+ | Async external API calls |

### Frontend Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| **UI Framework** | Vanilla HTML/CSS/JS | Lightweight dashboard (no build step) |
| **Styling** | Custom CSS + Glassmorphism | Premium visual design |
| **HTTP Client** | Fetch API | REST API communication |
| **Real-Time** | EventSource API | SSE for progress updates |
| **Rendering** | DOM Manipulation | Dynamic project list & status |

### Generated Project Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| **Framework** | React 18.2+ | Component-based UI |
| **Routing** | React Router 6.22+ | Client-side navigation |
| **Build Tool** | Vite 5.0+ | Fast bundling & HMR |
| **Styling** | Tailwind CSS 3.4+ | Utility-first CSS |
| **Animations** | Framer Motion 11.0+ | Motion design |
| **Icons** | Lucide React 0.400+ | Icon library |
| **Utilities** | clsx, tailwind-merge | Class name management |
| **Testing** | Vitest (optional) | Unit & integration tests |

### Infrastructure Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| **Database** | PostgreSQL (Supabase) | Relational data storage |
| **Vector DB** | ChromaDB | Embeddings for RAG |
| **Containerization** | Docker + Docker Compose | Environment consistency |
| **Process Manager** | Uvicorn | ASGI server |
| **Version Control** | Git | Code versioning |

---

## System Scalability

### Current Bottlenecks

1. **LLM API Latency**: Each agent call takes 2-5 seconds
   - **Mitigation**: Parallel agent execution where possible (Assigner)
   - **Future**: Local LLM deployment (Ollama)

2. **File I/O**: Writing large projects to disk
   - **Mitigation**: Async file operations
   - **Future**: Object storage (S3) for file persistence

3. **Build Compilation**: npm install/build takes 60-90 seconds
   - **Mitigation**: Skip install if node_modules exists
   - **Future**: Pre-built Docker images with common dependencies

### Performance Metrics

**Current Performance** (Gemini 2.0 Flash):
- Simple project (5 files): ~30 seconds
- Medium project (15 files): ~90 seconds
- Complex project (30+ files): ~180 seconds

**Token Usage**:
- Average project: 15,000 tokens ($0.00225 @ $0.15/1M tokens)
- Cost per project: <$0.01

### Future Optimizations

1. **Agent Parallelization**
   - Run UI Specialist + SEO Specialist in parallel
   - Concurrent file generation for independent files

2. **Smart Caching**
   - Cache Planner outputs for similar intents
   - Reuse components across projects

3. **Incremental Builds**
   - Vite's build cache for unchanged files
   - Only rebuild modified components

4. **Database Sharding**
   - Partition projects by creation date
   - Separate read replicas for analytics

---

## Conclusion

The **Vibe LangGraph Platform** employs a sophisticated system architecture that separates concerns across frontend, backend, and generated project layers. Key architectural decisions include:

✅ **Dual-State Storage**: Files exist on disk (for execution) and in database (for versioning)
✅ **Real-Time Feedback**: Server-Sent Events provide live progress updates
✅ **Multi-Phase Compilation**: 4-phase build pipeline ensures production readiness
✅ **Sandbox Isolation**: Each project in isolated directory with security controls
✅ **Async-First Design**: FastAPI + asyncpg for high concurrency
✅ **Stateless API**: Enables horizontal scaling
✅ **Preview System**: Dynamic serving with SPA fallback support

This architecture enables the platform to generate, validate, compile, and serve full-stack applications with minimal human intervention, while maintaining security, scalability, and user experience standards.

---

## System Metrics

| Metric | Value |
|--------|-------|
| **Average Project Generation Time** | 60-120 seconds |
| **Average Token Cost per Project** | <$0.01 USD |
| **API Endpoints** | 6 (generate, edit, validate, projects, messages, static) |
| **Agents in Pipeline** | 17+ specialized agents |
| **Build Phases** | 4 (install, build, dev, test) |
| **Database Tables** | 3 (projects, chat_messages, generation_logs) |
| **Supported Frameworks** | 4 (React, Next.js, Express, Fullstack) |
| **Maximum Project Size** | ~50 files, ~5000 LOC |
| **Preview Latency** | <100ms (serving from disk) |
| **Concurrent Users** | 10+ (limited by LLM API rate limits) |

---

**Document Version**: 1.0
**Last Updated**: February 2025
**Maintained By**: Vibe Development Team
