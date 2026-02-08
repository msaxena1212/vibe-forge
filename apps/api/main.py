from fastapi import FastAPI, HTTPException, Request
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from apps.api.routes import generate, edit, validate, report
import uvicorn
import os
import sys
import asyncio

# ============================================================
# NEW CODE / ST memory implementation: Fix Windows event loop for psycopg
# ============================================================
if sys.platform == 'win32':
    # psycopg requires SelectorEventLoop on Windows, not ProactorEventLoop
    asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
# ============================================================

# ============================================================
# LANGSMITH TRACING INTEGRATION - ADDED
# ============================================================
# Enable LangSmith tracing for observability and debugging
# Documentation: https://docs.smith.lang.chat/observability/how_to_guides/tracing/trace_with_langgraph
from dotenv import load_dotenv
load_dotenv()

# Configure LangSmith environment variables
# These enable automatic tracing of all LangChain/LangGraph operations
langsmith_api_key = os.getenv("LANGSMITH_API_KEY")
if langsmith_api_key:
    os.environ["LANGCHAIN_TRACING_V2"] = "true"  # ADDED: Enable tracing
    os.environ["LANGCHAIN_API_KEY"] = langsmith_api_key  # ADDED: Set API key
    os.environ["LANGCHAIN_PROJECT"] = os.getenv("LANGCHAIN_PROJECT", "vibe-langgraph-platform")  # ADDED: Set project name
    os.environ["LANGCHAIN_ENDPOINT"] = "https://api.smith.langchain.com"  # ADDED: LangSmith endpoint
    print("✅ LangSmith tracing enabled for project: vibe-langgraph-platform")
else:
    print("⚠️  LangSmith API key not found. Tracing disabled.")
    print("   To enable tracing, add LANGSMITH_API_KEY to your .env file")
    print("   Get your key from: https://smith.langchain.com/settings")
# ============================================================

app = FastAPI(title="Vibe LangGraph API", version="0.1.0")

from fastapi.middleware.cors import CORSMiddleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ============================================================
# NEW CODE (VFS): COOP/COEP Headers for WebContainers
# WebContainers require SharedArrayBuffer, which needs these
# cross-origin isolation headers on all responses.
# ============================================================
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request as StarletteRequest
from starlette.responses import Response as StarletteResponse

class COOPCOEPMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: StarletteRequest, call_next):
        response: StarletteResponse = await call_next(request)
        response.headers["Cross-Origin-Embedder-Policy"] = "credentialless"
        response.headers["Cross-Origin-Opener-Policy"] = "same-origin"
        return response

app.add_middleware(COOPCOEPMiddleware)
# ============================================================

app.include_router(generate.router, prefix="/api/v1/generate", tags=["generate"])
app.include_router(edit.router, prefix="/api/v1/edit", tags=["edit"])
app.include_router(validate.router, prefix="/api/v1/validate", tags=["validate"])
app.include_router(report.router, prefix="/api/v1/projects", tags=["report"])

import mimetypes
mimetypes.add_type('application/javascript', '.js')
mimetypes.add_type('application/javascript', '.jsx')

# ROBUST PATH RESOLUTION
# Get the project root directory (3 levels up from apps/api/main.py)
BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
FRONTEND_DIR = os.path.join(BASE_DIR, "frontend")
PROJECTS_DIR = os.path.join(FRONTEND_DIR, "p")

if not os.path.exists(FRONTEND_DIR):
    os.makedirs(FRONTEND_DIR, exist_ok=True)
if not os.path.exists(PROJECTS_DIR):
    os.makedirs(PROJECTS_DIR, exist_ok=True)

app.mount("/static", StaticFiles(directory=FRONTEND_DIR, html=True), name="static")

@app.get("/")
async def root():
    return FileResponse(os.path.join(FRONTEND_DIR, 'index.html'))

# ============================================================
# OLD CODE (Pre-VFS): SPA Fallback - Serving project files from server disk
# VFS: Preview now served from WebContainer dev server in browser.
# No server-side file serving needed for generated projects.
# ============================================================
# @app.get("/static/p/{project_id}/{file_path:path}")
# async def serve_project_files(project_id: str, file_path: str):
#     import os
#     from fastapi import HTTPException
#
#     project_root = os.path.join(PROJECTS_DIR, project_id)
#
#     # Security check: prevent directory traversal
#     if ".." in file_path:
#         raise HTTPException(status_code=400, detail="Invalid path")
#
#     # 1. Try exact match in dist (Priority for built apps)
#     dist_full_path = os.path.join(project_root, "dist", file_path)
#     if os.path.exists(dist_full_path) and os.path.isfile(dist_full_path):
#         return FileResponse(dist_full_path)
#
#     # 2. Try exact match in root (For source files or raw assets)
#     full_path = os.path.join(project_root, file_path)
#     if os.path.exists(full_path) and os.path.isfile(full_path):
#         return FileResponse(full_path)
#
#     # 3. SPA Fallback: If not found, and likely a route, serve index.html
#     # Only fallback if it DOES NOT have an extension (likely a route like /about)
#     filename = os.path.basename(file_path)
#     if "." not in filename:
#         # Serve dist/index.html if built
#         dist_index = os.path.join(project_root, "dist", "index.html")
#         if os.path.exists(dist_index):
#              return FileResponse(dist_index)
#         # Fallback to root index.html (experimental/dev)
#         root_index = os.path.join(project_root, "index.html")
#         if os.path.exists(root_index):
#              return FileResponse(root_index)
#
#     raise HTTPException(status_code=404, detail="File not found")
# ============================================================

from utils.db import init_db

@app.on_event("startup")
async def on_startup():
    pass

@app.get("/api/v1/projects")
async def get_projects():
    from apps.api.deps import get_project_store
    import traceback
    try:
        store = get_project_store()
        projects = await store.get_history()
        
        return [p.model_dump() for p in projects]
    except Exception as e:
        print(f"CRITICAL ERROR in get_projects: {e}")
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/v1/projects/{project_id}/messages")
async def get_project_messages(project_id: str):
    from apps.api.deps import get_project_store
    store = get_project_store()
    messages = await store.get_chat_messages(project_id)
    return messages

if __name__ == "__main__":
    uvicorn.run("apps.api.main:app", host="0.0.0.0", port=8000, reload=True)
