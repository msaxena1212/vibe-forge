from fastapi import FastAPI, HTTPException, Request
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from apps.api.routes import generate, edit, validate, report, action, chat, debug
import uvicorn
import os
from dotenv import load_dotenv

load_dotenv()
app = FastAPI(title="Vibe LangGraph API", version="0.1.0")

from fastapi.middleware.cors import CORSMiddleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(generate.router, prefix="/api/v1/generate", tags=["generate"])
app.include_router(edit.router, prefix="/api/v1/edit", tags=["edit"])
app.include_router(validate.router, prefix="/api/v1/validate", tags=["validate"])
app.include_router(report.router, prefix="/api/v1/projects", tags=["report"])
app.include_router(action.router, prefix="/api/v1/action", tags=["action"])
app.include_router(chat.router, prefix="/api/v1/chat", tags=["chat"])
app.include_router(debug.router, prefix="/api/v1/debug", tags=["debug"])

import mimetypes
mimetypes.add_type('application/javascript', '.js')
mimetypes.add_type('application/javascript', '.jsx')

BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
FRONTEND_DIR = os.path.join(BASE_DIR, "frontend")
PROJECTS_DIR = os.path.join(FRONTEND_DIR, "p")

if not os.path.exists(PROJECTS_DIR):
    os.makedirs(PROJECTS_DIR, exist_ok=True)

@app.get("/api")
async def api_root():
    return {
        "name": "Vibe LangGraph API",
        "version": "0.1.0",
        "status": "operational",
        "endpoints": {
            "generate": "/api/v1/generate",
            "edit": "/api/v1/edit",
            "validate": "/api/v1/validate",
            "projects": "/api/v1/projects"
        }
    }

@app.get("/health")
async def health():
    return {"status": "healthy", "service": "vibe-api"}

@app.get("/")
async def root():
    return FileResponse(os.path.join(FRONTEND_DIR, 'index.html'))

@app.get("/p/{project_id}/{file_path:path}")
async def serve_project_files(project_id: str, file_path: str):
    project_root = os.path.join(PROJECTS_DIR, project_id)
    
    if ".." in file_path:
        raise HTTPException(status_code=400, detail="Invalid path")

    # 1. Try exact match in dist (Priority for built apps)
    dist_full_path = os.path.join(project_root, "dist", file_path)
    if os.path.exists(dist_full_path) and os.path.isfile(dist_full_path):
        return FileResponse(dist_full_path)

    # 2. Try exact match in root (For source files or raw assets)
    full_path = os.path.join(project_root, file_path)
    if os.path.exists(full_path) and os.path.isfile(full_path):
        return FileResponse(full_path)
    
    # 3. SPA Fallback: If not found, and likely a route, serve index.html
    filename = os.path.basename(file_path)
    if "." not in filename:
        dist_index = os.path.join(project_root, "dist", "index.html")
        if os.path.exists(dist_index):
             return FileResponse(dist_index)
        root_index = os.path.join(project_root, "index.html")
        if os.path.exists(root_index):
             return FileResponse(root_index)

    raise HTTPException(status_code=404, detail="File not found")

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
    host = os.getenv("HOST", "[IP_ADDRESS]")
    port = int(os.getenv("PORT", 8000))
    uvicorn.run("apps.api.main:app", host=host, port=port)
