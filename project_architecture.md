# Vibe LangGraph Platform - Complete Project Architecture

## Table of Contents
1. [System Overview](#system-overview)
2. [Architecture Principles](#architecture-principles)
3. [Directory Structure](#directory-structure)
4. [Core State Machine](#core-state-machine)
5. [Agent System (17 Specialized Agents)](#agent-system)
6. [Workflow Orchestration](#workflow-orchestration)
7. [API Layer](#api-layer)
8. [Memory & Persistence](#memory--persistence)
9. [Utilities & Infrastructure](#utilities--infrastructure)
10. [Build Pipeline](#build-pipeline)
11. [Self-Healing System](#self-healing-system)
12. [Configuration](#configuration)
13. [Frontend Architecture](#frontend-architecture)
14. [Advanced Features](#advanced-features)
15. [Key Innovations](#key-innovations)

---

## System Overview

**Vibe LangGraph Platform** is an autonomous, multi-agent code generation system that transforms natural language descriptions into production-ready React applications. Built on **LangGraph** and powered by **Google Gemini 2.0 Flash**, the platform orchestrates 17+ specialized AI agents through a sophisticated state-driven workflow.

### Key Capabilities
- **Full-Stack Generation**: React/Next.js frontends with optional Express backends
- **Self-Healing**: Automatic error detection and correction through validation loops
- **Build Verification**: Multi-phase compilation (install → build → dev → test)
- **RAG-Enhanced**: Vector search integration for architectural context
- **Premium UI**: Glassmorphism, animations, and responsive design patterns
- **Streaming API**: Real-time progress updates via Server-Sent Events

---

## Architecture Principles

### 1. State-Driven Orchestration
All agents operate on a shared `CodebaseState` that flows through the graph, ensuring consistency and traceability.

### 2. Separation of Concerns
Each agent has a single, well-defined responsibility:
- **Orchestrators**: Route, Plan, Assign
- **Creators**: Generate, Copywrite, Design
- **Quality Control**: Validate, Debug, Compile
- **Specialists**: Backend, React, UI, SEO

### 3. Self-Healing Architecture
Failed validations trigger an escalation strategy:
- **0-3 retries**: Debugger (surgical fixes)
- **4-8 retries**: Editor (deep rewrites)
- **>8 retries**: Graceful termination

### 4. Immutable History
All project states are persisted to a PostgreSQL database with full chat history, enabling conversational editing and iterative refinement.

---

## Directory Structure

```
poc-04022026/
├── agents/                  # 18 specialized AI agents
│   ├── guardrail/          # Input sanitization & safety (Entry Point)
│   ├── router/             # Intent classification & routing
│   ├── planner/            # Architectural planning & design tokens
│   ├── assigner/           # Task delegation to specialists
│   ├── seeker/             # Industry research & context gathering
│   ├── copywriter/         # Content generation (headers, CTAs)
│   ├── fetch_images/       # Asset sourcing (Unsplash/LoremFlickr)
│   ├── image_generator/    # AI image prompt generation
│   ├── generator/          # Primary code implementation
│   ├── backend_architect/  # Backend API & database design
│   ├── react_specialist/   # Advanced React components
│   ├── ui_specialist/      # Visual polish & animations
│   ├── seo_specialist/     # Performance & SEO auditing
│   ├── linker/             # Import/export integrity
│   ├── validator/          # Quality assurance & diagnostics
│   ├── compiler/           # Build pipeline execution
│   ├── debugger/           # Error correction & patching
│   ├── editor/             # Incremental code modifications
│   └── chatter/            # Conversational interactions
│
├── apps/api/               # FastAPI backend
│   ├── main.py            # Application entry & CORS config
│   ├── deps.py            # Dependency injection
│   └── routes/
│       ├── action.py      # Unified streaming action endpoint
│       ├── generate.py    # Main generation endpoint (Legacy)
│       ├── edit.py        # Project editing endpoint
│       ├── validate.py    # Manual validation endpoint
│       └── report.py      # Project history & analytics
│
├── graph/                  # LangGraph orchestration
│   ├── state.py           # CodebaseState schema
│   ├── workflow.py        # Graph definition & node connections
│   └── router.py          # Conditional routing logic
│
├── memory/                 # Persistence layer
│   ├── models.py          # SQLModel schemas (Project, ChatMessage)
│   ├── project_store.py   # Project CRUD operations
│   └── diff_engine.py     # Version control & diff tracking
│
├── utils/                  # Shared utilities
│   ├── llm.py             # Gemini integration & token tracking
│   ├── vector_store.py    # ChromaDB RAG implementation
│   ├── formatter.py       # JSON parsing & state sanitization
│   ├── db.py              # Async PostgreSQL connection
│   ├── file_parser.py     # Code analysis utilities
│   └── dependency_graph.py # Import relationship mapping
│
├── frontend/               # Project output hub
│   ├── index.html         # Dashboard UI
│   ├── assets/            # Static resources
│   └── p/                 # Generated projects
│       └── {project_id}/  # Isolated project directories
│
├── configs/                # Configuration files
│   └── models.yaml        # Agent-specific model assignments
│
├── docs/                   # Documentation
│   ├── HOW_IT_WORKS.md    # System overview
│   └── agent_architecture.md # Agent deep dive
│
├── scripts/                # Utility scripts
│   └── index_codebase.py  # Vector database indexing
│
├── tests/                  # Integration tests
│   ├── full_workflow_test.py
│   └── system_test.py
│
├── .env                    # Environment variables
├── requirements.txt        # Python dependencies
├── docker-compose.yml      # Container orchestration
└── README.md              # Project overview
```

---

## Core State Machine

### CodebaseState Schema

The `CodebaseState` TypedDict (graph/state.py:17-43) is the central data structure:

```python
class CodebaseState(TypedDict):
    # Project Files
    files: Dict[str, FileState]              # File contents & metadata
    dependencyGraph: Dict[str, List[str]]    # Import relationships

    # User Context
    userIntent: str                          # Original request
    messages: List[Any]                      # Conversation history
    framework: Literal["nextjs", "react", "expo", "express", "fullstack"]

    # Planning & Design
    plan: Dict[str, Any]                     # Technical specification
    reasoning: str                           # Architectural rationale
    plan_summary: str                        # High-level overview
    design_tokens: Dict[str, Any]            # Colors, fonts, spacing
    mock_data: Dict[str, Any]                # JSON datasets
    copy_data: Dict[str, Any]                # Generated text content
    images_to_generate: List[Dict[str, str]] # Asset specifications

    # Quality Control
    seo_report: Optional[Dict[str, Any]]     # Performance metrics
    diagnostic_report: Optional[str]         # Validation errors
    fix_instructions: Optional[str]          # Debugging guidance
    proposed_patches: List[Dict[str, Any]]   # Pending code changes

    # Workflow State
    current_step: str                        # Active agent/phase
    compile_phase: Optional[Literal["install", "build", "dev_check", "test", "complete"]]
    retry_count: Annotated[int, operator.add]
    attempted_fixes: List[str]               # Fix deduplication

    # Tracking & Analytics
    total_tokens: Annotated[int, operator.add]
    model_calls: Annotated[int, operator.add]
    token_usage: Annotated[Dict[str, int], merge_usage]  # Per-agent costs
    project_id: Optional[str]
    errors: List[str]
    suggested_actions: List[str]
```

### State Reducer Pattern
The `Annotated[T, operator.add]` pattern automatically merges values across agent updates:
- `total_tokens` accumulates across all agents
- `retry_count` increments on validation failures
- `token_usage` merges per-agent costs using a custom `merge_usage` function

---

## Agent System

### Agent Architecture Pattern

All agents follow a consistent structure:

```python
async def run_<agent_name>(state: CodebaseState) -> Dict[str, Any]:
    """
    1. Load LLM instance
    2. Extract relevant state
    3. Load agent prompt from prompt.md
    4. Build context-aware messages
    5. Call LLM with resilient retry logic
    6. Parse and validate response
    7. Update state (files, diagnostics, tokens)
    8. Persist changes to disk
    9. Return state updates
    """
```

### Agent Catalog

#### 0. Guardrail (agents/guardrail/agent.py)
**Role**: Input sanitization & safety gatekeeper
**Input**: User request + conversation history
**Output**: Safety report (`is_safe`, `reason`, `corrected_intent`)
**Logic**: Detects malicious prompts, PII, irrelevant chatter, and prompt injections.
**Key Feature**: Permanent entry point for all workflows.

#### 1. Router (agents/router/agent.py)
**Role**: Intelligent intent classification
**Input**: User request + conversation history
**Output**: Route decision (`planner`, `editor`, or `chatter`)
**Logic**: Uses LLM to analyze request semantics and determine workflow entry point
**Key Feature**: Greeting detection with regex fast-path to avoid unnecessary LLM calls

#### 2. Planner (agents/planner/agent.py)
**Role**: Technical architect & design strategist
**Input**: User intent + existing files + vector search results
**Output**: Complete project blueprint with:
- File structure manifest
- Design tokens (colors, typography, spacing)
- Mock data (JSON datasets)
- Image asset specifications
- Framework selection

**Key Features**:
- **Mandatory File Enforcement**: Injects required files (package.json, vite.config.js, etc.) based on framework
- **RAG Integration**: Searches vector store for relevant architectural patterns (planner/agent.py:52-70)
- **Context Preservation**: Loads last 30 conversation turns for iterative planning

**Output Schema** (planner/agent.py:154-166):
```json
{
  "reasoning": {
    "brand_tone": "Luxury, Cyberpunk",
    "architectural_logic": "Component-based architecture...",
    "ux_strategy": "Mobile-first, glassmorphism..."
  },
  "plan_summary": "High-level description...",
  "design_tokens": {
    "primary_colors": ["#FF6B6B", "#4ECDC4"],
    "typography": ["Inter", "Space Grotesk"],
    "spacing_system": "8px base grid"
  },
  "mock_data": { /* Structured JSON */ },
  "images_to_generate": [
    {"path": "assets/hero.png", "prompt": "Cinematic 3D render..."}
  ],
  "files": [
    {"path": "src/App.jsx", "description": "Main router component"}
  ],
  "assignments": [
    {"agent": "backend_architect", "task": "Design REST API"}
  ]
}
```

#### 3. Assigner (agents/assigner/agent.py)
**Role**: Task delegation orchestrator
**Input**: Plan from Planner
**Output**: Assignment list for specialized agents
**Routing Logic**: Determines if Backend Architect, React Specialist, or standard pipeline is needed

#### 4. Seeker (agents/seeker/agent.py)
**Role**: Industry researcher
**Input**: User intent + domain context
**Output**: Enriched `reasoning` with trends, terminology, and content ideas
**Use Case**: Provides domain-specific context for copywriting and design

#### 5. Copywriter (agents/copywriter/agent.py)
**Role**: Brand voice architect
**Input**: Plan + design tokens
**Output**: High-conversion copy (headlines, CTAs, body text)
**Rules**:
- No Lorem Ipsum
- Value proposition in <2 seconds
- Structured H1 → H2 → P hierarchy

#### 6. Fetch Images (agents/fetch_images/agent.py)
**Role**: Asset sourcing specialist
**Input**: Image specifications from plan
**Output**: Downloaded images from Unsplash/LoremFlickr
**Storage**: Persisted to `frontend/p/{project_id}/assets/`

#### 7. Image Generator (agents/image_generator/agent.py)
**Role**: Cinematic asset architect
**Input**: Image concepts from plan
**Output**: Detailed AI prompts with:
- Visual style (e.g., "Minimalist 3D Render")
- Lighting (e.g., "Golden hour", "Cyberpunk neon")
- Technical specs (e.g., "8k resolution", "Unreal Engine 5")

#### 8. Generator (agents/generator/agent.py)
**Role**: Primary code implementation engine
**Input**: Plan + copy + design tokens + mock data
**Output**: Complete file structure with:
- React components (src/components/)
- Pages (src/pages/)
- Hooks (src/hooks/)
- Services (src/services/)
- Configuration files (package.json, vite.config.js, etc.)

**Key Features**:
- **Path Enforcement** (generator/agent.py:94-118): Forces React code into `src/`, config files to root
- **ESM Safety**: Converts CommonJS to ESM for type:module projects
- **Safety Net** (generator/agent.py:171-241): Injects missing mandatory files if not generated
- **Disk Persistence**: Immediately writes to `frontend/p/{project_id}/`

**Operations Format**:
```json
{
  "operations": [
    {
      "type": "create_file",
      "path": "src/App.jsx",
      "content": "import React from 'react'...",
      "description": "Main application component"
    }
  ]
}
```

#### 9. Backend Architect (agents/backend_architect/agent.py)
**Role**: Systems engineer for data layer
**Input**: Plan with backend requirements
**Output**: Express/FastAPI code, database schemas, REST/GraphQL APIs
**Specialization**: Triggered by Assigner for full-stack projects

#### 10. React Specialist (agents/react_specialist/agent.py)
**Role**: Advanced React/Next.js expert
**Input**: Plan with complex frontend requirements
**Output**: Type-safe, modular components with state management
**Specialization**: Atomic design patterns, hooks, context providers

#### 11. UI Specialist (agents/ui_specialist/agent.py)
**Role**: Visual polisher
**Input**: Generated code + design tokens
**Output**: Enhanced files with:
- Glassmorphism (backdrop-blur, border-opacity)
- Micro-interactions (hover states, transitions)
- Framer Motion animations
- Tailwind utility refinements

**Patching Logic** (ui_specialist/agent.py:44-66):
```python
patches = [
  {"path": "src/App.jsx", "new_content": "/* Enhanced */"}
]
# Preserves lastEditedBy='ui_specialist' for tracking
```

#### 12. SEO Specialist (agents/seo_specialist/agent.py)
**Role**: Performance & visibility auditor
**Input**: Generated files
**Output**: SEO report with:
- Semantic SEO checks (H1 usage, meta descriptions)
- Performance hints (lazy loading, script optimization)
- Accessibility scores (contrast ratios, ARIA labels)

#### 13. Linker (agents/linker/agent.py)
**Role**: Import/export integrity checker
**Input**: All files
**Output**: Fixed import paths, asset references
**Key Features**:
- **Proactive Patching**: Can modify any file to fix broken links
- **Truncation Detection**: Rejects patches missing closing tags (linker/agent.py:88-90)
- **File Deletion**: Removes forbidden files (e.g., duplicate configs)

#### 14. Validator (agents/validator/agent.py)
**Role**: Quality assurance gatekeeper
**Input**: Generated files + proposed patches
**Output**: Pass/Fail + diagnostic report

**Validation Checks** (validator/checks.py):
1. **Structural Integrity**:
   - Mandatory files (package.json, index.html, src/index.jsx)
   - Script tag hygiene (relative paths)
   - Src directory presence

2. **Import Integrity** (validator/checks.py:9-45):
   - Recursive import scanning
   - Missing file detection
   - Extension resolution (.jsx, .js, .tsx)

3. **Duplicate Declaration Check** (validator/checks.py:81-92):
   - Detects imports that shadow inline declarations
   - Example: `import Foo from './Foo'` + `const Foo = () => {}`

**Failure Handling** (validator/agent.py:132-166):
```python
if structural_errors:
    # Persist even on failure (failsafe)
    persist_to_disk(files_to_validate)
    return {
        "current_step": "needs_fix",
        "diagnostic_report": primary_error,
        "retry_count": state.get("retry_count", 0) + 1
    }
```

**Success Path** (validator/agent.py:231-278):
```python
# Commit all files to disk
for patch in proposed_patches:
    persist_to_disk(path, content)

return {
    "current_step": "validation_complete",
    "compile_phase": "install"  # Trigger build pipeline
}
```

#### 15. Compiler (agents/compiler/agent.py)
**Role**: Multi-phase build orchestrator
**Phases**:
1. **Install** (compiler/agent.py:126-156): `npm install`
   - Optimization: Skips if node_modules exists
2. **Build** (compiler/agent.py:159-236): `npm run build`
   - Auto-fixes: Missing index.css, missing @vitejs/plugin-react
   - Verification: Ensures dist/ directory exists
3. **Dev Check** (compiler/agent.py:239-306): `npm run dev` (10s timeout)
   - Detects runtime crashes on startup
4. **Test** (compiler/agent.py:309-350): `npm test`
   - Skips if no test script in package.json

**Auto-Fix Examples** (compiler/agent.py:48-113):
- Injects missing `import React` in App.jsx
- Normalizes index.html script paths to `./src/index.jsx`
- Adds Vitest config to vite.config.js
- Restores mandatory files from state if missing on disk

**Error Categorization** (compiler/agent.py:198-202):
```python
if "Could not resolve" in log:
    return "MISSING_FILE"
elif "SyntaxError" in log:
    return "SYNTAX_ERROR"
```

#### 16. Debugger (agents/debugger/agent.py)
**Role**: Surgical error correction
**Input**: Diagnostic report + failed files + attempted fixes
**Output**: Patched files with fixes applied

**Key Features**:
- **RAG-Enhanced** (debugger/agent.py:38-56): Searches vector store for similar error patterns
- **Duplicate Prevention** (debugger/agent.py:104-112): Uses MD5 checksums to avoid retry loops
- **Missing File Creation**: If diagnostic contains "MISSING_FILE", creates the file instead of just fixing imports
- **Disk Persistence**: Immediately writes fixes to project hub

**Patching Example**:
```json
{
  "patches": [
    {
      "path": "src/components/Button.jsx",
      "new_content": "import React from 'react';...",
      "description": "Fixed missing React import"
    }
  ]
}
```

#### 17. Editor (agents/editor/agent.py)
**Role**: High-precision incremental modifier
**Input**: User modification request + existing files
**Output**: Minimal diffs preserving design fidelity
**Principles**:
- Surgical changes only
- Preserve design tokens
- Maintain architectural patterns

#### 18. Chatter (agents/chatter/agent.py)
**Role**: Conversational liaison
**Input**: Chat-only requests (explanations, questions)
**Output**: Natural language responses
**Use Case**: "Explain how authentication works", "What does this code do?"

---

## Workflow Orchestration

### Graph Definition (graph/workflow.py:24-125)

```python
def create_workflow():
    workflow = StateGraph(CodebaseState)

    # Add all 17+ agents as nodes
    workflow.add_node("router", run_router)
    workflow.add_node("planner", run_planner)
    # ... (all other agents)

    # Entry point
    workflow.set_entry_point("guardrail")

    # Guardrail routing
    workflow.add_conditional_edges("guardrail", route_safety, {
        "router": "router",
        "chatter": "chatter"
    })

    # Conditional routing from Router
    workflow.add_conditional_edges("router", route_request, {
        "planner": "planner",
        "editor": "editor",
        "chatter": "chatter"
    })

    # Linear spine
    workflow.add_edge("planner", "assigner")
    workflow.add_conditional_edges("assigner", route_assignments, {
        "backend_architect": "backend_architect",
        "react_specialist": "react_specialist",
        "seeker": "seeker"
    })

    # Specialist loops back to assigner
    workflow.add_edge("backend_architect", "assigner")
    workflow.add_edge("react_specialist", "assigner")

    # Standard pipeline
    workflow.add_edge("seeker", "copywriter")
    workflow.add_edge("copywriter", "fetch_images")
    workflow.add_edge("fetch_images", "image_generator")
    workflow.add_edge("image_generator", "generator")
    workflow.add_edge("generator", "ui_specialist")
    workflow.add_edge("ui_specialist", "seo_specialist")
    workflow.add_edge("seo_specialist", "linker")
    workflow.add_edge("linker", "validator")

    # Self-healing loop
    workflow.add_conditional_edges("validator", route_validator, {
        "editor": "editor",
        "debugger": "debugger",
        "compiler": "compiler",
        "end": END
    })

    # Compiler routing
    workflow.add_conditional_edges("compiler", route_compiler, {
        "debugger": "debugger",
        "editor": "editor",
        "compiler": "compiler",  # Phase loop
        "end": END
    })

    # Post-fix routing
    workflow.add_conditional_edges("debugger", route_debugger, {
        "compiler": "compiler",  # Build fix
        "linker": "linker"       # Logic fix
    })

    workflow.add_edge("editor", "linker")
    workflow.add_edge("chatter", END)

    return workflow.compile()
```

### Routing Functions (graph/router.py)

#### route_request (router.py:59-68)
```python
def route_request(state: CodebaseState) -> Literal["planner", "editor", "chatter"]:
    route = state.get("current_step", "planner")
    if route not in ["planner", "editor", "chatter"]:
        return "planner"
    return route
```

#### route_validator (router.py:4-29)
**Escalation Strategy**:
- **0-3 retries**: Debugger (surgical fixes)
- **4-8 retries**: Editor (deep rewrites)
- **>8 retries**: End (failsafe)

```python
def route_validator(state: CodebaseState) -> Literal["editor", "debugger", "compiler", "end"]:
    retry_count = state.get("retry_count", 0)

    if current_step == "needs_fix":
        if retry_count > 8:
            return "end"  # Failsafe
        if retry_count > 2:
            return "editor"  # Escalate
        return "debugger"  # Standard

    return "compiler"  # Validation passed
```

#### route_compiler (router.py:31-57)
**Phase Management**:
```python
def route_compiler(state: CodebaseState) -> Literal["debugger", "editor", "compiler", "end"]:
    compile_phase = state.get("compile_phase", "install")

    if current_step == "build_error":
        if retry_count > 15:
            return "end"
        if retry_count > 3:
            return "editor"
        return "debugger"

    if compile_phase != "complete":
        return "compiler"  # Next phase

    return "end"  # Success
```

#### route_assignments (router.py:69-90)
**Sequential Specialist Execution**:
```python
def route_assignments(state: CodebaseState) -> Literal["backend_architect", "react_specialist", "seeker"]:
    assignments = state.get("plan", {}).get("assignments", [])
    files = state.get("files", {})

    # Check if backend needed and not done
    backend_assigned = any("backend" in a.get("agent", "").lower() for a in assignments)
    backend_done = any(f.get("lastEditedBy") == "backend_architect" for f in files.values())

    if backend_assigned and not backend_done:
        return "backend_architect"

    # Check if react specialist needed and not done
    react_assigned = any("react" in a.get("agent", "").lower() for a in assignments)
    react_done = any(f.get("lastEditedBy") == "react_specialist" for f in files.values())

    if react_assigned and not react_done:
        return "react_specialist"

    return "seeker"  # Continue to standard pipeline
```

---

## API Layer

### FastAPI Application (apps/api/main.py)

#### Core Setup (main.py:1-22)
```python
app = FastAPI(title="Vibe LangGraph API", version="0.1.0")

# CORS Configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Route Registration
app.include_router(generate.router, prefix="/api/v1/generate")
app.include_router(edit.router, prefix="/api/v1/edit")
app.include_router(validate.router, prefix="/api/v1/validate")
app.include_router(report.router, prefix="/api/v1/projects")
```

#### Static File Serving (main.py:28-80)
```python
# Robust path resolution
BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
FRONTEND_DIR = os.path.join(BASE_DIR, "frontend")
PROJECTS_DIR = os.path.join(FRONTEND_DIR, "p")

app.mount("/static", StaticFiles(directory=FRONTEND_DIR, html=True))

@app.get("/static/p/{project_id}/{file_path:path}")
async def serve_project_files(project_id: str, file_path: str):
    # Security: Prevent directory traversal
    if ".." in file_path:
        raise HTTPException(status_code=400, detail="Invalid path")

    # Priority 1: Built app (dist/)
    dist_path = os.path.join(PROJECTS_DIR, project_id, "dist", file_path)
    if os.path.exists(dist_path):
        return FileResponse(dist_path)

    # Priority 2: Source files
    src_path = os.path.join(PROJECTS_DIR, project_id, file_path)
    if os.path.exists(src_path):
        return FileResponse(src_path)

    # Priority 3: SPA fallback (for routes)
    if "." not in os.path.basename(file_path):
        dist_index = os.path.join(PROJECTS_DIR, project_id, "dist", "index.html")
        if os.path.exists(dist_index):
            return FileResponse(dist_index)

    raise HTTPException(status_code=404, detail="File not found")
```

### Generate Endpoint (apps/api/routes/generate.py)

#### Streaming Architecture (generate.py:43-296)
```python
@router.post("/")
async def generate_project(request: GenerateRequest):
    intent = request.intent
    project_id = request.project_id

    # Fast path: Greeting detection
    greeting_pattern = r"^(hi+|hey+|hello+|hlo+|greetings|hola)[\s.!]*$"
    if re.match(greeting_pattern, intent.strip().lower()):
        # Return instant chat response
        return StreamingResponse(chat_generator(), media_type="application/json")

    async def stream_generator():
        workflow = create_workflow()

        # Load existing project state if editing
        if project_id:
            existing_data = await store.get_latest(project_id)
            # Merge history, files, design tokens...

        # Initialize state
        initial_state = CodebaseState(
            files={},
            userIntent=intent,
            framework="react",
            # ... (all fields)
        )

        # Persist early snapshot
        await store.save_snapshot(intent, initial_state, project_id)

        # Stream workflow events
        async for event in workflow.astream(initial_state, config={"recursion_limit": 100}):
            for node_name, update in event.items():
                # Stream reasoning
                if "reasoning" in update:
                    yield json.dumps({"type": "reasoning", "agent": node_name, ...}) + "\n"

                # Stream status updates
                yield json.dumps({"type": "status", "name": next_node, ...}) + "\n"

                # Stream diagnostics
                if "diagnostic_report" in update:
                    yield json.dumps({"type": "console", "content": update["diagnostic_report"], ...}) + "\n"

                # Accumulate state
                final_result = merge_state(final_result, update)

        # Final snapshot
        await store.save_snapshot(intent, final_result, project_id)

        # Build assistant response
        assistant_text = f"## 🧠 Architect Reasoning\n{reasoning}\n\n..."
        await store.add_chat_message(project_id, "assistant", assistant_text)

        yield json.dumps({"type": "result", "data": final_result, "project_id": project_id}) + "\n"

    return StreamingResponse(stream_generator(), media_type="application/x-ndjson")
```

#### Stream Event Types (generate.py:16-35)
```python
NODE_NAMES = {
    "router": "🧭 Router: Analyzing user intent...",
    "planner": "🛸 Architect: Designing the blueprint...",
    "generator": "💻 Developer: Implementing components...",
    "validator": "🛡️ QA: Running diagnostic scan...",
    "compiler": "⚙️ Compiler: Installing & Building Project...",
    "debugger": "🩹 Debugger: Surgically repairing errors...",
    # ... (all agents)
}
```

### Project History Endpoints (main.py:88-107)
```python
@app.get("/api/v1/projects")
async def get_projects():
    store = get_project_store()
    projects = await store.get_history()
    return [p.model_dump() for p in projects]

@app.get("/api/v1/projects/{project_id}/messages")
async def get_project_messages(project_id: str):
    store = get_project_store()
    messages = await store.get_chat_messages(project_id)
    return messages
```

---

## Memory & Persistence

### Database Models (memory/models.py)

#### Project Model (models.py:6-27)
```python
class Project(SQLModel, table=True):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()), primary_key=True)
    user_intent: str = Field(index=True)
    description: Optional[str]
    framework: Optional[str] = Field(default="vanilla")
    status: str = Field(default="draft")  # draft, generating, completed, error

    # State Snapshot
    files: Dict = Field(default={}, sa_type=JSON)
    dependency_graph: Dict = Field(default={}, sa_type=JSON)
    reasoning: Optional[str]
    plan_summary: Optional[str]
    design_tokens: Dict = Field(default={}, sa_type=JSON)
    mock_data: Dict = Field(default={}, sa_type=JSON)
    copy_data: Dict = Field(default={}, sa_type=JSON)
    seo_report: Dict = Field(default={}, sa_type=JSON)
    images_to_generate: List[Dict] = Field(default=[], sa_type=JSON)

    # Analytics
    total_tokens: int = Field(default=0)
    token_usage: Dict = Field(default={}, sa_type=JSON)

    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)
```

#### ChatMessage Model (models.py:38-44)
```python
class ChatMessage(SQLModel, table=True):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()), primary_key=True)
    project_id: str = Field(foreign_key="project.id", index=True)
    role: str  # user, assistant, system
    content: str
    created_at: datetime = Field(default_factory=datetime.utcnow)
```

### ProjectStore (memory/project_store.py)

#### Save Snapshot (project_store.py:28-75)
```python
async def save_snapshot(self, user_intent: str, state: Dict[str, Any], project_id: Optional[str] = None) -> str:
    session_maker = await self.get_session_maker()
    async with session_maker() as session:
        if project_id:
            # Update existing
            project = await session.get(Project, project_id)
            if project:
                project.files = state.get("files", {})
                project.total_tokens = state.get("total_tokens", 0)
                project.design_tokens = state.get("design_tokens", {})
                # ... (all fields)
                project.updated_at = datetime.utcnow()
                await session.commit()
                return project.id

        # Create new
        project = Project(
            id=project_id or str(uuid.uuid4()),
            user_intent=user_intent,
            framework=state.get("framework", "react"),
            files=state.get("files", {}),
            # ... (all fields)
        )
        session.add(project)
        await session.commit()
        return project.id
```

#### Active Sync (project_store.py:104-156)
**Disk-First Strategy**: When loading a project, read files from disk to capture manual edits:

```python
async def get_latest(self, project_id: str) -> Optional[Dict]:
    project = await session.get(Project, project_id)
    if not project:
        return None

    # ACTIVE SYNC: Read from disk
    disk_files = {}
    project_path = f"frontend/p/{project_id}"

    if os.path.exists(project_path):
        for root, _, files in os.walk(project_path):
            # Skip build artifacts
            if "node_modules" in root or ".git" in root or "dist" in root:
                continue

            for file in files:
                # Skip binary files
                if file.endswith(('.png', '.jpg', '.woff', ...)):
                    continue

                full_path = os.path.join(root, file)
                rel_path = os.path.relpath(full_path, project_path).replace("\\", "/")

                try:
                    with open(full_path, "r", encoding="utf-8") as f:
                        disk_files[rel_path] = {
                            "content": f.read(),
                            "language": rel_path.split('.')[-1]
                        }
                except:
                    pass  # Skip unreadable files

    # Merge: Disk takes precedence over DB
    merged_files = {**project.files, **disk_files}

    return {
        "files": merged_files,
        "design_tokens": project.design_tokens,
        # ... (all fields)
    }
```

### Database Connection (utils/db.py)

#### Async PostgreSQL Setup (db.py:22-38)
```python
async def get_db_engine() -> AsyncEngine:
    global _engine
    if _engine is None:
        # Convert Supabase-style URL
        if DATABASE_URL.startswith("postgres://"):
            DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql+asyncpg://", 1)

        _engine = create_async_engine(
            DATABASE_URL,
            echo=False,
            connect_args={"statement_cache_size": 0},  # Supabase pooler compatibility
            pool_pre_ping=True,
            pool_recycle=300
        )
    return _engine
```

#### Schema Migration (db.py:40-66)
```python
async def init_db():
    engine = await get_db_engine()
    async with engine.begin() as conn:
        # Create tables
        await conn.run_sync(SQLModel.metadata.create_all)

        # Create updated_at trigger
        await conn.execute(text("""
        CREATE OR REPLACE FUNCTION update_updated_at_column()
        RETURNS TRIGGER AS $$
        BEGIN
            NEW.updated_at = now();
            RETURN NEW;
        END;
        $$ language 'plpgsql';
        """))

        await conn.execute(text("""
        CREATE TRIGGER update_project_updated_at
        BEFORE UPDATE ON project
        FOR EACH ROW
        EXECUTE PROCEDURE update_updated_at_column();
        """))
```

---

## Utilities & Infrastructure

### LLM Integration (utils/llm.py)

#### Model Factory (llm.py:10-39)
```python
def get_llm(model_name: str = None, agent_name: str = "planner"):
    api_key = os.getenv("GOOGLE_API_KEY")

    # Load per-agent model from configs/models.yaml
    if not model_name:
        try:
            config_path = os.path.join(base_dir, "configs", "models.yaml")
            with open(config_path, "r") as f:
                config = yaml.safe_load(f)
                model_name = config.get("models", {}).get(agent_name, "models/gemini-1.5-flash")
        except:
            model_name = "models/gemini-1.5-flash"

    return ChatGoogleGenerativeAI(
        model=model_name,
        google_api_key=api_key,
        max_retries=10,
        timeout=60
    )
```

#### Resilient Calling (llm.py:41-58)
```python
async def resilient_call(ainvoke_fn, messages):
    @retry(
        stop=stop_after_attempt(5),
        wait=wait_exponential(multiplier=1, min=2, max=10),
        retry=retry_if_exception_type((httpx.RemoteProtocolError, httpx.ReadTimeout, ...)),
        before_sleep=lambda retry_state: print(f"[RETRY] Attempt {retry_state.attempt_number}...")
    )
    async def _call():
        return await ainvoke_fn(messages)

    return await _call()
```

#### Token Extraction (llm.py:60-93)
```python
def extract_tokens(response) -> int:
    # Check modern LangChain usage_metadata
    if hasattr(response, "usage_metadata"):
        usage = response.usage_metadata
        if isinstance(usage, dict):
            return usage.get("total_tokens", 0)
        if hasattr(usage, "total_tokens"):
            return usage.total_tokens

    # Check legacy response_metadata
    if hasattr(response, "response_metadata"):
        meta = response.response_metadata
        if hasattr(meta, "get"):
            token_usage = meta.get("token_usage")
            if token_usage:
                return token_usage.get("total_tokens", 0)

    return 0
```

### Vector Store (utils/vector_store.py)

#### ChromaDB Integration (vector_store.py:7-20)
```python
class VectorStore:
    def __init__(self, collection_name: str = "codebase_index", persist_directory: str = "./.chroma_db"):
        try:
            self.client = chromadb.PersistentClient(path=persist_directory)
            self.embedding_fn = embedding_functions.DefaultEmbeddingFunction()
            self.collection = self.client.get_or_create_collection(
                name=collection_name,
                embedding_function=self.embedding_fn
            )
            self.active = True
        except Exception as e:
            print(f"[VectorStore] Initialization failed: {e}")
            self.active = False
```

#### Document Indexing (vector_store.py:22-39)
```python
def add_documents(self, documents: List[str], metadatas: List[Dict[str, Any]], ids: Optional[List[str]] = None):
    if not self.active:
        return

    if not ids:
        ids = [str(uuid.uuid4()) for _ in documents]

    self.collection.add(
        documents=documents,
        metadatas=metadatas,
        ids=ids
    )
```

#### Semantic Search (vector_store.py:41-72)
```python
def search(self, query: str, n_results: int = 5) -> List[Dict[str, Any]]:
    if not self.active or self.collection.count() == 0:
        return []

    results = self.collection.query(
        query_texts=[query],
        n_results=n_results
    )

    # Format results
    formatted_results = []
    for i in range(len(results["documents"][0])):
        formatted_results.append({
            "content": results["documents"][0][i],
            "metadata": results["metadatas"][0][i],
            "id": results["ids"][0][i],
            "distance": results["distances"][0][i]
        })

    return formatted_results
```

### Formatter Utilities (utils/formatter.py)

#### State Sanitization (formatter.py:4-30)
```python
def sanitize_state(state: Any) -> Any:
    """Recursively convert non-serializable objects to JSON-safe types."""
    if isinstance(state, dict):
        return {k: sanitize_state(v) for k, v in state.items()}
    elif isinstance(state, list):
        return [sanitize_state(v) for v in state]
    elif isinstance(state, BaseMessage):
        return {
            "type": state.type,
            "content": state.content,
            "additional_kwargs": getattr(state, "additional_kwargs", {})
        }
    elif hasattr(state, "dict") and callable(state.dict):
        return sanitize_state(state.dict())
    else:
        try:
            json.dumps(state)
            return state
        except (TypeError, OverflowError):
            return str(state)
```

#### Robust JSON Parsing (formatter.py:32-62)
```python
def parse_json_dict(content: str) -> dict:
    """Extract JSON from LLM output with markdown and list handling."""
    # 1. Try markdown block
    json_match = re.search(r"```json\n?(.*?)\n?```", content, re.DOTALL)
    if json_match:
        content = json_match.group(1).strip()
    else:
        # Fallback: First { to last }
        json_match = re.search(r"(\{.*\})", content, re.DOTALL)
        if json_match:
            content = json_match.group(1).strip()

    try:
        data = json.loads(content)

        # Unwrap single-item lists
        if isinstance(data, list) and len(data) > 0:
            if isinstance(data[0], dict):
                return data[0]

        if isinstance(data, dict):
            return data
    except:
        pass

    return {}
```

---

## Build Pipeline

### Compiler Phases (agents/compiler/agent.py)

#### Phase 1: Install (compiler/agent.py:126-156)
```python
if compile_phase == "install":
    # Optimization: Skip if node_modules exists
    if os.path.exists(os.path.join(project_path, "node_modules")):
        return {
            "compile_phase": "build",
            "logs": [{"content": "Skipping install (node_modules exists)", "source": "system"}]
        }

    stdout, stderr, code = await run_command_safe("npm install --no-audit --no-fund", project_path)

    if code != 0:
        return {
            "current_step": "build_error",
            "diagnostic_report": f"INSTALLATION FAILURE:\n{stderr}",
            "retry_count": state.get("retry_count", 0) + 1,
            "compile_phase": "install"
        }

    return {"compile_phase": "build"}
```

#### Phase 2: Build (compiler/agent.py:159-236)
```python
if compile_phase == "build":
    stdout, stderr, code = await run_command_safe("npm run build", project_path)

    if code != 0:
        # Auto-Fix: Missing index.css
        if 'Could not resolve "./index.css"' in stderr:
            css_path = os.path.join(project_path, "src", "index.css")
            os.makedirs(os.path.dirname(css_path), exist_ok=True)
            with open(css_path, "w") as f:
                f.write("@tailwind base;\n@tailwind components;\n@tailwind utilities;")

            # Retry build
            stdout, stderr, code = await run_command_safe("npm run build", project_path)

        # Auto-Fix: Missing @vitejs/plugin-react
        if "ERR_MODULE_NOT_FOUND" in stderr and "@vitejs/plugin-react" in stderr:
            await run_command_safe("npm install @vitejs/plugin-react --save-dev", project_path)
            stdout, stderr, code = await run_command_safe("npm run build", project_path)

        if code != 0:
            return {
                "current_step": "build_error",
                "diagnostic_report": f"BUILD FAILURE:\n{stdout}\n{stderr}",
                "compile_phase": "build"
            }

    # Verify dist exists
    if not os.path.exists(os.path.join(project_path, "dist")):
        return {
            "current_step": "build_error",
            "diagnostic_report": "BUILD VERIFICATION FAILURE: 'dist' folder not found",
            "compile_phase": "build"
        }

    return {"compile_phase": "dev_check"}
```

#### Phase 3: Dev Check (compiler/agent.py:239-306)
```python
if compile_phase == "dev_check":
    async def check_dev_server():
        def _check():
            process = subprocess.Popen(
                "npm run dev",
                cwd=project_path,
                shell=True,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE
            )

            try:
                stdout, stderr = process.communicate(timeout=10)
                return_code = process.returncode
            except subprocess.TimeoutExpired:
                # Timeout means server started successfully
                process.kill()
                return "", "", 0

            return stdout, stderr, return_code

        return await asyncio.to_thread(_check)

    stdout, stderr, code = await check_dev_server()

    if code != 0:
        return {
            "current_step": "build_error",
            "diagnostic_report": f"RUNTIME FAILURE (npm run dev):\n{stderr}",
            "compile_phase": "dev_check"
        }

    return {"compile_phase": "test"}
```

#### Phase 4: Test (compiler/agent.py:309-350)
```python
if compile_phase == "test":
    # Check if test script exists
    with open(os.path.join(project_path, "package.json"), 'r') as f:
        pkg = json.load(f)
        if "test" not in pkg.get("scripts", {}):
            return {"compile_phase": "complete"}

    stdout, stderr, code = await run_command_safe("npm test", project_path)

    if code != 0:
        return {
            "current_step": "build_error",
            "diagnostic_report": f"Automated Tests Failed:\n{stderr}",
            "compile_phase": "test"
        }

    return {"compile_phase": "complete"}
```

### Auto-Fix Mechanisms (compiler/agent.py:48-113)

#### Code Hygiene Fixes
```python
async def _auto_fix_code():
    # 1. Inject missing React import
    if os.path.exists("src/App.jsx"):
        content = open("src/App.jsx", "r").read()
        if "import React" not in content:
            new_content = "import React from 'react';\n" + content
            open("src/App.jsx", "w").write(new_content)

    # 2. Normalize index.html script paths
    if os.path.exists("index.html"):
        content = open("index.html", "r").read()
        content = re.sub(r'src="/src/index\.jsx"', 'src="./src/index.jsx"', content)
        open("index.html", "w").write(content)

    # 3. Inject Vitest config
    if os.path.exists("vite.config.js"):
        content = open("vite.config.js", "r").read()
        if "test:" not in content and "vitest" in content.lower():
            insertion = "\n  test: {\n    globals: true,\n    environment: 'jsdom',\n  },"
            # Naive injection before last closing brace
            content = content.replace("})", insertion + "})")
            open("vite.config.js", "w").write(content)

    # 4. Restore missing mandatory files from state
    mandatory = ["package.json", "index.html", "src/index.jsx", ...]
    for rel_path in mandatory:
        if not os.path.exists(rel_path) and rel_path in state["files"]:
            os.makedirs(os.path.dirname(rel_path), exist_ok=True)
            with open(rel_path, "w") as f:
                f.write(state["files"][rel_path]["content"])
```

---

## Self-Healing System

### Validation Loop (graph/router.py:4-29)

```mermaid
graph TD
    V[Validator] -->|Pass| C[Compiler]
    V -->|Fail 0-3x| D[Debugger]
    V -->|Fail 4-8x| E[Editor]
    V -->|Fail >8x| END[Graceful Exit]

    D -->|Fix Applied| L[Linker]
    L --> V

    E -->|Rewrite Applied| L

    C -->|Build Error 0-3x| D
    C -->|Build Error 4-15x| E
    C -->|Build Error >15x| END
    C -->|Phase Complete| C
    C -->|All Phases Pass| END
```

### Error Detection (agents/validator/checks.py)

#### Import Integrity Scan (checks.py:9-45)
```python
def check_import_integrity(files: dict) -> list[str]:
    errors = []
    paths = set(files.keys())

    for path, data in files.items():
        if not path.endswith((".jsx", ".js", ".tsx", ".ts")):
            continue

        content = data.get("content", "")

        # Find all relative imports
        import_matches = re.findall(r"from\s+['\"](\.[^'\"]+)['\"]", content)

        current_dir = os.path.dirname(path)

        for imp in import_matches:
            # Resolve relative path
            if imp.startswith("./"):
                target = os.path.join(current_dir, imp[2:])
            elif imp.startswith("../"):
                target = os.path.join(os.path.dirname(current_dir), imp[3:])
            else:
                continue

            target = target.replace("\\", "/").strip("/")

            # Check with extension resolution
            possible_targets = [target]
            if "." not in os.path.basename(target):
                possible_targets.extend([f"{target}.jsx", f"{target}.js", f"{target}.tsx", f"{target}.ts"])

            if not any(t in paths for t in possible_targets):
                errors.append(f"MISSING_FILE: Import Failure in {path}. Could not find '{imp}'.")

    return errors
```

#### Duplicate Declaration Check (checks.py:81-92)
```python
for path, data in files.items():
    if path.endswith((".jsx", ".js")):
        content = data.get("content", "")

        # Find imports: import Foo from ...
        imports = re.findall(r'import\s+(\w+)\s+from', content)

        # Find declarations: const Foo =, function Foo, class Foo
        declarations = re.findall(r'(?:const|function|class)\s+(\w+)', content)

        for decl in declarations:
            if decl in imports:
                errors.append(f"Duplicate Declaration in {path}: '{decl}' is both imported and declared inline.")
```

### Fix Application (agents/debugger/agent.py)

#### Duplicate Prevention (debugger/agent.py:104-112)
```python
import hashlib

for patch in patches:
    path = patch.get("path")
    new_content = patch.get("new_content")

    # Generate checksum
    checksum = hashlib.md5(new_content.encode('utf-8')).hexdigest()
    fix_sig = f"{path}:{checksum}"

    # Check if already attempted
    if fix_sig in state.get("attempted_fixes", []):
        continue  # Skip duplicate

    # Record attempt
    new_attempted_fixes.append(fix_sig)
```

#### RAG-Enhanced Debugging (debugger/agent.py:38-56)
```python
try:
    from utils.vector_store import VectorStore
    vs = VectorStore(collection_name="codebase_index")

    if vs.count() > 0:
        query = f"{user_intent} {diagnostic[:200]}"
        results = vs.search(query, n_results=3)

        if results:
            rag_context = "### RELEVANT CODE KNOWLEDGE (RAG):\n"
            for res in results:
                source = res['metadata'].get('source', 'Unknown')
                snippet = res['content'][:1000]
                rag_context += f"File: {source}\nContent:\n{snippet}\n---\n"
except Exception as e:
    print(f"[Debugger] RAG failed: {e}")
```

---

## Configuration

### Model Assignment (configs/models.yaml)
```yaml
models:
  planner: models/gemini-2.0-flash
  generator: models/gemini-2.0-flash
  editor: models/gemini-2.0-flash
  linker: models/gemini-2.0-flash
  assigner: models/gemini-2.0-flash
  backend_architect: models/gemini-2.0-flash
  react_specialist: models/gemini-2.0-flash
  seeker: models/gemini-2.0-flash
  chatter: models/gemini-2.0-flash
  debugger: models/gemini-2.0-flash
  copywriter: models/gemini-2.0-flash
  fetch_images: models/gemini-2.0-flash
  image_generator: models/gemini-2.0-flash
  router: models/gemini-2.0-flash
  seo_specialist: models/gemini-2.0-flash
  ui_specialist: models/gemini-2.0-flash
  validator: models/gemini-2.0-flash
```

### Environment Variables (.env)
```bash
GOOGLE_API_KEY=<gemini_api_key>
DATABASE_URL=postgresql://user:pass@host:5432/db
```

### Dependencies (requirements.txt)
```
fastapi>=0.109.0
uvicorn>=0.27.0
langgraph>=0.0.10
langchain>=0.3.0
langchain_google_genai>=0.0.9
pydantic>=2.0.0
python-dotenv>=1.0.0
httpx>=0.26.0
sqlmodel>=0.0.14
asyncpg>=0.29.0
supabase>=2.3.0
google-generativeai>=0.3.0
pytest>=8.0.0
chromadb>=0.4.22
```

---

## Frontend Architecture

### Dashboard (frontend/index.html)
- **High-fidelity UI**: Chart.js analytics, real-time project stats
- **Glassmorphism**: Backdrop-blur overlays
- **Mobile-first**: Responsive navigation with universal hamburger menu
- **Premium interactions**: Intersection Observer reveal effects

### Project Hub Structure (frontend/p/{project_id}/)
```
p/
└── {project_id}/           # UUID-based project directory
    ├── package.json        # Dependencies
    ├── index.html          # SPA entry
    ├── vite.config.js      # Build config
    ├── tailwind.config.js  # Theme config
    ├── postcss.config.js   # CSS processing
    ├── src/
    │   ├── index.jsx       # React mount
    │   ├── App.jsx         # Router shell
    │   ├── index.css       # Global Tailwind styles
    │   ├── components/     # Reusable components
    │   ├── pages/          # Route pages
    │   ├── hooks/          # Custom React hooks
    │   └── services/       # API integrations
    ├── dist/               # Build output (served via /static/p/{id}/)
    └── assets/             # Images, fonts
```

### Serving Strategy (main.py:46-80)
1. **Priority 1**: Built app (`dist/{file}`)
2. **Priority 2**: Source files (`{file}`)
3. **Priority 3**: SPA fallback (`dist/index.html` for routes)

---

## Advanced Features

### 1. RAG-Enhanced Planning (agents/planner/agent.py:52-70)
```python
from utils.vector_store import VectorStore
vs = VectorStore(collection_name="codebase_index", persist_directory="./.chroma_db")

if vs.count() > 0:
    results = vs.search(user_intent, n_results=3)

    context_str = "\n\n### RELEVANT ARCHITECTURAL CONTEXT:\n"
    for res in results:
        source = res['metadata'].get('source', 'Unknown')
        snippet = res['content'][:1500]
        context_str += f"File: {source}\nContent:\n{snippet}\n---\n"

    # Inject into prompt
    messages.append(HumanMessage(content=f"...{context_str}"))
```

### 2. Active Sync (memory/project_store.py:104-156)
When loading a project, the system reads files from disk to capture manual edits, merging them with the database snapshot (disk takes precedence).

### 3. Multi-Phase Compilation (agents/compiler/agent.py)
- **Install** → **Build** → **Dev Check** → **Test**
- Auto-fixes for common errors (missing CSS, missing plugins)
- Graceful degradation (skips test if no script)

### 4. Streaming Progress (apps/api/routes/generate.py:114-296)
Real-time updates via Server-Sent Events:
- `type: "status"` - Agent transitions
- `type: "reasoning"` - Architectural explanations
- `type: "console"` - Diagnostic logs
- `type: "result"` - Final snapshot

### 5. Token Cost Tracking (graph/state.py:35)
```python
token_usage: Annotated[Dict[str, int], merge_usage]  # Per-agent granular tracking
```

Output example:
```json
{
  "planner": 1523,
  "generator": 8942,
  "validator": 421,
  "total_tokens": 10886
}
```

### 6. Conversational Editing (apps/api/routes/generate.py:137-152)
```python
if project_id:
    existing_data = await store.get_latest(project_id)
    files = existing_data.get("files", {})
    design_tokens = existing_data.get("design_tokens", {})
    history = await store.get_chat_messages(project_id)

    # Merge history into state
    for msg in history:
        if msg.role == "user":
            messages.append(HumanMessage(content=msg.content))
        elif msg.role == "assistant":
            messages.append(AIMessage(content=msg.content))
```

---

## Key Innovations

### 1. Escalation-Based Self-Healing
Unlike traditional retry loops, the system escalates fix strategies:
- **Light fixes** (Debugger) for early failures
- **Heavy rewrites** (Editor) for persistent issues
- **Graceful termination** to prevent infinite loops

### 2. Dual-State Architecture
Files exist in two places:
- **Database**: Full state snapshot for versioning
- **Disk**: Live project files for build execution

The "Active Sync" strategy merges both, prioritizing disk to capture manual edits.

### 3. Agent Specialization
Instead of monolithic generation, the system uses 17+ specialized agents:
- **Orchestrators** route and plan
- **Creators** generate code
- **Specialists** handle complex domains (React, backends)
- **Quality Control** validates and fixes

### 4. RAG-Enhanced Context
Vector search provides architectural patterns and error solutions from an indexed codebase, improving:
- Planning accuracy (finding similar project structures)
- Debugging speed (retrieving fix patterns)

### 5. Streaming Architecture
Real-time progress updates provide:
- **Transparency**: Users see which agent is active
- **Interruptibility**: Can cancel long-running workflows
- **Debuggability**: Full diagnostic logs in real-time

### 6. Build-Aware Generation
Unlike pure code generators, this system:
- **Validates** syntax and imports before committing
- **Compiles** the project (npm install, build, dev, test)
- **Auto-fixes** common build errors
- **Verifies** the app actually runs

---

## Workflow Summary

### New Project Generation
1. **Router** → Classify intent → Route to **Planner**
2. **Planner** → Design architecture → **Assigner**
3. **Assigner** → Delegate to specialists (Backend/React) or continue
4. **Seeker** → Research industry context
5. **Copywriter** → Generate premium copy
6. **Fetch Images** → Download assets
7. **Image Generator** → Create AI prompts
8. **Generator** → Implement all files
9. **UI Specialist** → Polish with animations
10. **SEO Specialist** → Audit performance
11. **Linker** → Fix imports/exports
12. **Validator** → Run diagnostics
    - **Pass** → **Compiler**
    - **Fail** → **Debugger** (0-3x) or **Editor** (4-8x)
13. **Compiler** → Install → Build → Dev → Test
    - **Error** → **Debugger** or **Editor**
    - **Success** → **END**

### Editing Existing Project
1. **Router** → Classify intent → Route to **Editor**
2. **Editor** → Apply minimal diffs → **Linker**
3. **Linker** → Audit connectivity → **Validator**
4. *[Same validation/compilation loop as above]*

### Chat-Only Request
1. **Router** → Classify intent → Route to **Chatter**
2. **Chatter** → Generate response → **END**

---

## Conclusion

The **Vibe LangGraph Platform** represents a sophisticated multi-agent system that autonomously generates, validates, and compiles production-ready React applications. Through its state-driven architecture, specialized agent ecosystem, self-healing validation loops, and multi-phase build pipeline, it achieves a level of code quality and reliability rarely seen in generative coding platforms.

**Core Strengths**:
- **17+ Specialized Agents** for modular, maintainable orchestration
- **Self-Healing Architecture** with escalation strategies
- **Build-Aware Generation** that verifies actual executability
- **RAG-Enhanced Context** for architectural intelligence
- **Streaming API** for real-time transparency
- **Dual-State Persistence** for versioning and live editing

**Technology Stack**:
- **Orchestration**: LangGraph (state machines)
- **LLM**: Google Gemini 2.0 Flash
- **Backend**: FastAPI + PostgreSQL + ChromaDB
- **Frontend**: React + Vite + Tailwind CSS
- **Build**: npm + Vite + Vitest

This architecture enables the platform to transform natural language descriptions like "Create a luxury cyberpunk e-commerce store" into fully functional, tested, and deployable applications with minimal human intervention.
