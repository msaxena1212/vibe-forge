# import sys
# import asyncio

# if sys.platform == 'win32':
#     asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())

# from fastapi import FastAPI, HTTPException, Request
# from fastapi.staticfiles import StaticFiles
# from fastapi.responses import FileResponse
# from apps.api.routes import generate, edit, validate, report, action, chat, debug
# import uvicorn
# import os
# from langsmith import Client
# from langgraph.checkpoint.postgres import PostgresSaver

# # Check if LangSmith API key is set
# if os.getenv("LANGSMITH_API_KEY"):
#     try:
#         client = Client()
#         # Set environment variables for tracing
#         os.environ["LANGCHAIN_TRACING_V2"] = "true"
#         os.environ["LANGCHAIN_PROJECT"] = "vibe-langgraph-platform"
#         print("✅ LangSmith tracing enabled for project: vibe-langgraph-platform")
#     except Exception as e:
#         print(f"⚠️ LangSmith client initialization failed: {e}")
# else:
#     print("⚠️ LANGSMITH_API_KEY not set. Tracing disabled.")
# # ============================================================

# app = FastAPI(title="Vibe LangGraph API", version="3.0")

# # ============================================================
# # CORS MIDDLEWARE - ADDED
# # ============================================================
# from fastapi.middleware.cors import CORSMiddleware

# app.add_middleware(
#     CORSMiddleware,
#     allow_origins=["*"],
#     allow_credentials=True,
#     allow_methods=["*"],
#     allow_headers=["*"],
# )
# # ============================================================

# # ============================================================
# # NOTE: COOP/COEP middleware removed — no longer needed.
# # Sandpack (CodeSandbox) doesn't require cross-origin isolation
# # headers (those were only needed for WebContainers/SharedArrayBuffer).
# # ============================================================

# app.include_router(action.router, prefix="/api/v1/action", tags=["action"])
# app.include_router(chat.router, prefix="/api/v1/chat", tags=["chat"])
# app.include_router(generate.router, prefix="/api/v1/generate", tags=["generate"])
# app.include_router(edit.router, prefix="/api/v1/edit", tags=["edit"])
# app.include_router(debug.router, prefix="/api/v1/debug", tags=["debug"])
# app.include_router(validate.router, prefix="/api/v1/validate", tags=["validate"])
# app.include_router(report.router, prefix="/api/v1/projects", tags=["report"])

# import mimetypes
# mimetypes.add_type('application/javascript', '.js')
# mimetypes.add_type('application/javascript', '.jsx')

# # ROBUST PATH RESOLUTION
# # Get the project root directory (3 levels up from apps/api/main.py)
# BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
# FRONTEND_DIR = os.path.join(BASE_DIR, "frontend")
# PROJECTS_DIR = os.path.join(FRONTEND_DIR, "p")

# if not os.path.exists(FRONTEND_DIR):
#     os.makedirs(FRONTEND_DIR, exist_ok=True)
# if not os.path.exists(PROJECTS_DIR):
#     os.makedirs(PROJECTS_DIR, exist_ok=True)

# app.mount("/static", StaticFiles(directory=FRONTEND_DIR, html=True), name="static")

# @app.get("/")
# async def root():
#     return FileResponse(os.path.join(FRONTEND_DIR, 'index.html'))

# # ============================================================
# # OLD CODE (Pre-VFS): SPA Fallback - Serving project files from server disk
# # VFS: Preview now served from WebContainer dev server in browser.
# # No server-side file serving needed for generated projects.
# # ============================================================
# # @app.get("/static/p/{project_id}/{file_path:path}")
# # async def serve_project_files(project_id: str, file_path: str):
# #     import os
# #     from fastapi import HTTPException
# #
# #     project_root = os.path.join(PROJECTS_DIR, project_id)
# #
# #     # Security check: prevent directory traversal
# #     if ".." in file_path:
# #         raise HTTPException(status_code=400, detail="Invalid path")
# #
# #     # 1. Try exact match in dist (Priority for built apps)
# #     dist_full_path = os.path.join(project_root, "dist", file_path)
# #     if os.path.exists(dist_full_path) and os.path.isfile(dist_full_path):
# #         return FileResponse(dist_full_path)
# #
# #     # 2. Try exact match in root (For source files or raw assets)
# #     full_path = os.path.join(project_root, file_path)
# #     if os.path.exists(full_path) and os.path.isfile(full_path):
# #         return FileResponse(full_path)
# #
# #     # 3. SPA Fallback: If not found, and likely a route, serve index.html
# #     # Only fallback if it DOES NOT have an extension (likely a route like /about)
# #     filename = os.path.basename(file_path)
# #     if "." not in filename:
# #         # Serve dist/index.html if built
# #         dist_index = os.path.join(project_root, "dist", "index.html")
# #         if os.path.exists(dist_index):
# #              return FileResponse(dist_index)
# #         # Fallback to root index.html (experimental/dev)
# #         root_index = os.path.join(project_root, "index.html")
# #         if os.path.exists(root_index):
# #              return FileResponse(root_index)
# #
# #     raise HTTPException(status_code=404, detail="File not found")
# # ============================================================

# from utils.db import init_db, init_checkpointer

# @app.on_event("startup")
# async def on_startup():
#     try:
#         await init_db()
#         print("[STARTUP] Database tables verified.")
#     except Exception as e:
#         print(f"[STARTUP] DB init failed (non-fatal, will retry on first request): {e}")
#     try:
#         await init_checkpointer()
#         print("[STARTUP] Checkpoint tables verified.")
#     except Exception as e:
#         print(f"[STARTUP] Checkpointer init failed (non-fatal): {e}")

# @app.get("/api/v1/projects")
# async def get_projects():
#     from apps.api.deps import get_project_store
#     import traceback
#     try:
#         store = get_project_store()
#         projects = await store.get_history()
        
#         return [p.model_dump() for p in projects]
#     except Exception as e:
#         print(f"CRITICAL ERROR in get_projects: {e}")
#         traceback.print_exc()
#         raise HTTPException(status_code=500, detail=str(e))

# @app.get("/api/v1/projects/{project_id}/files")
# async def get_project_files(project_id: str):
#     """Fetch code files from ChromaDB for a given project."""
#     try:
#         from utils.vector_store import code_store
#         files = code_store.load_project_files(project_id)
#         return {"project_id": project_id, "files": files, "count": len(files)}
#     except Exception as e:
#         print(f"[API] Failed to load files for {project_id}: {e}")
#         raise HTTPException(status_code=500, detail=f"Failed to load project files: {str(e)}")

# @app.get("/api/v1/projects/{project_id}/messages")
# async def get_project_messages(project_id: str):
#     from apps.api.deps import get_project_store
#     store = get_project_store()
#     messages = await store.get_chat_messages(project_id)
#     # Explicit serialization to avoid SQLAlchemy detached-instance issues
#     return [{"id": m.id, "role": m.role, "content": m.content, "created_at": str(m.created_at)} for m in messages]

# if __name__ == "__main__":
#     uvicorn.run(
#         "apps.api.main:app",
#         host="0.0.0.0",
#         port=8000
#     )




import sys
import asyncio

# ============================================================
# 🔥 WINDOWS EVENT LOOP FIX (backup measure)
# ============================================================
if sys.platform == "win32":
    try:
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    except Exception:
        pass
# ============================================================

from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from fastapi.middleware.cors import CORSMiddleware

import uvicorn
import os
import mimetypes

# 🚫 DO NOT import PostgresSaver here
# from langgraph.checkpoint.postgres import PostgresSaver  ❌

# ============================================================
# Optional: LangSmith tracing
# ============================================================
if os.getenv("LANGSMITH_API_KEY"):
    try:
        from langsmith import Client  # safe import
        client = Client()
        os.environ["LANGCHAIN_TRACING_V2"] = "true"
        os.environ["LANGCHAIN_PROJECT"] = "vibe-langgraph-platform"
        print("[OK] LangSmith tracing enabled")
    except Exception as e:
        print(f"[WARNING] LangSmith init failed: {e}")
else:
    print("[WARNING] LANGSMITH_API_KEY not set. Tracing disabled.")

# ============================================================
# FastAPI App
# ============================================================
app = FastAPI(title="Vibe LangGraph API", version="3.0")

# ============================================================
# CORS
# ============================================================
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ============================================================
# Routers
# ============================================================
from apps.api.routes import generate, edit, validate, report, action, chat, debug

app.include_router(action.router, prefix="/api/v1/action", tags=["action"])
app.include_router(chat.router, prefix="/api/v1/chat", tags=["chat"])
app.include_router(generate.router, prefix="/api/v1/generate", tags=["generate"])
app.include_router(edit.router, prefix="/api/v1/edit", tags=["edit"])
app.include_router(debug.router, prefix="/api/v1/debug", tags=["debug"])
app.include_router(validate.router, prefix="/api/v1/validate", tags=["validate"])
app.include_router(report.router, prefix="/api/v1/projects", tags=["report"])

# ============================================================
# Static + Frontend Paths
# ============================================================
mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("application/javascript", ".jsx")

BASE_DIR = os.path.dirname(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
)
FRONTEND_DIR = os.path.join(BASE_DIR, "frontend")
PROJECTS_DIR = os.path.join(FRONTEND_DIR, "p")

os.makedirs(FRONTEND_DIR, exist_ok=True)
os.makedirs(PROJECTS_DIR, exist_ok=True)

app.mount("/static", StaticFiles(directory=FRONTEND_DIR, html=True), name="static")


@app.get("/")
async def root():
    return FileResponse(os.path.join(FRONTEND_DIR, "index.html"))


# ============================================================
# DATABASE + CHECKPOINTER STARTUP
# ============================================================
from utils.db import init_db, init_checkpointer


@app.on_event("startup")
async def on_startup():
    try:
        await init_db()
        print("[STARTUP] Database tables verified.")
    except Exception as e:
        print(f"[STARTUP] DB init failed (non-fatal): {e}")

    try:
        # 🔥 init_checkpointer must lazy-import PostgresSaver inside
        await init_checkpointer()
        print("[STARTUP] Checkpoint tables verified.")
    except Exception as e:
        print(f"[STARTUP] Checkpointer init failed (non-fatal): {e}")


# ============================================================
# API ENDPOINTS
# ============================================================
@app.get("/api/v1/projects")
async def get_projects():
    from apps.api.deps import get_project_store

    store = get_project_store()
    projects = await store.get_history()
    return [p.model_dump() for p in projects]


@app.get("/api/v1/projects/{project_id}/files")
async def get_project_files(project_id: str):
    try:
        from utils.vector_store import code_store

        files = code_store.load_project_files(project_id)
        return {"project_id": project_id, "files": files, "count": len(files)}
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Failed to load project files: {str(e)}"
        )


@app.get("/api/v1/projects/{project_id}/messages")
async def get_project_messages(project_id: str):
    from apps.api.deps import get_project_store

    store = get_project_store()
    messages = await store.get_chat_messages(project_id)

    return [
        {
            "id": m.id,
            "role": m.role,
            "content": m.content,
            "created_at": str(m.created_at),
        }
        for m in messages
    ]


# ============================================================
# ENTRYPOINT
# ============================================================
if __name__ == "__main__":
    uvicorn.run(
        "apps.api.main:app",
        host="0.0.0.0",
        port=8000,
        reload=False,  # IMPORTANT on Windows
    )