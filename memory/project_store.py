import json
import os
import shutil
import uuid
from datetime import datetime
from typing import Dict, Any, Optional, List
from pydantic import BaseModel, Field

# Models for file-based persistence
class ChatMessageModel(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    role: str
    content: str
    created_at: str = Field(default_factory=lambda: datetime.utcnow().isoformat())

class ProjectModel(BaseModel):
    id: str
    user_intent: str
    description: Optional[str] = None
    framework: str = "vanilla"
    status: str = "completed"
    files: Dict[str, Any] = {}
    dependency_graph: Dict[str, Any] = {}
    total_tokens: int = 0
    token_usage: Dict[str, int] = {}
    reasoning: Optional[str] = None
    plan_summary: Optional[str] = None
    design_tokens: Dict[str, Any] = {}
    mock_data: Dict[str, Any] = {}
    copy_data: Dict[str, Any] = {}
    seo_report: Dict[str, Any] = {}
    images_to_generate: List[Dict[str, Any]] = []
    created_at: str = Field(default_factory=lambda: datetime.utcnow().isoformat())
    updated_at: str = Field(default_factory=lambda: datetime.utcnow().isoformat())

class ProjectStore:
    def __init__(self):
        self.base_dir = os.path.abspath("frontend/p")
        if not os.path.exists(self.base_dir):
            os.makedirs(self.base_dir, exist_ok=True)

    def _get_project_dir(self, project_id: str) -> str:
        return os.path.join(self.base_dir, project_id)

    def _get_metadata_path(self, project_id: str) -> str:
        return os.path.join(self._get_project_dir(project_id), ".vibe-metadata.json")

    def _get_history_path(self, project_id: str) -> str:
        return os.path.join(self._get_project_dir(project_id), ".vibe-history.json")

    async def save_snapshot(self, user_intent: str, state: Dict[str, Any], project_id: Optional[str] = None) -> str:
        if not project_id:
            project_id = str(uuid.uuid4())
        
        project_dir = self._get_project_dir(project_id)
        os.makedirs(project_dir, exist_ok=True)
        
        metadata_path = self._get_metadata_path(project_id)
        
        # Load existing or create new
        if os.path.exists(metadata_path):
            with open(metadata_path, "r", encoding="utf-8") as f:
                data = json.load(f)
                project = ProjectModel(**data)
                project.updated_at = datetime.utcnow().isoformat()
        else:
            project = ProjectModel(
                id=project_id,
                user_intent=user_intent, 
                created_at=datetime.utcnow().isoformat()
            )

        # Update fields
        project.files = state.get("files", {})
        project.dependency_graph = state.get("dependencyGraph", {})
        project.total_tokens = state.get("total_tokens", 0)
        project.token_usage = state.get("token_usage", {})
        project.reasoning = state.get("reasoning")
        project.plan_summary = state.get("plan_summary")
        project.design_tokens = state.get("design_tokens", {})
        project.mock_data = state.get("mock_data", {})
        project.copy_data = state.get("copy_data", {})
        project.seo_report = state.get("seo_report", {})
        project.images_to_generate = state.get("images_to_generate", [])
        project.framework = state.get("framework", "vanilla")
        project.description = state.get("plan_summary")

        # Save to file
        with open(metadata_path, "w", encoding="utf-8") as f:
            f.write(project.model_dump_json(indent=2))
            
        return project.id

    async def add_chat_message(self, project_id: str, role: str, content: str) -> str:
        history_path = self._get_history_path(project_id)
        messages = []
        
        if os.path.exists(history_path):
            with open(history_path, "r", encoding="utf-8") as f:
                try:
                    data = json.load(f)
                    messages = [ChatMessageModel(**m) for m in data]
                except:
                    messages = []
        
        new_msg = ChatMessageModel(role=role, content=content)
        messages.append(new_msg)
        
        with open(history_path, "w", encoding="utf-8") as f:
            f.write(json.dumps([m.model_dump() for m in messages], indent=2))
            
        return new_msg.id

    async def get_history(self) -> List[ProjectModel]:
        projects = []
        if not os.path.exists(self.base_dir):
            return []
            
        for pid in os.listdir(self.base_dir):
            meta_path = self._get_metadata_path(pid)
            if os.path.exists(meta_path):
                try:
                    with open(meta_path, "r", encoding="utf-8") as f:
                        data = json.load(f)
                        projects.append(ProjectModel(**data))
                except Exception as e:
                    print(f"Error loading project {pid}: {e}")
        
        # Sort by updated_at desc
        projects.sort(key=lambda p: p.updated_at, reverse=True)
        return projects

    async def get_chat_messages(self, project_id: str) -> List[ChatMessageModel]:
        history_path = self._get_history_path(project_id)
        if not os.path.exists(history_path):
            return []
            
        with open(history_path, "r", encoding="utf-8") as f:
            try:
                data = json.load(f)
                return [ChatMessageModel(**m) for m in data]
            except:
                return []

    async def get_latest(self, project_id: str) -> Optional[Dict]:
        meta_path = self._get_metadata_path(project_id)
        if not os.path.exists(meta_path):
            return None
            
        try:
            with open(meta_path, "r", encoding="utf-8") as f:
                data = json.load(f)
                project = ProjectModel(**data)
                
            # ACTIVE SYNC: Read from disk
            disk_files = {}
            project_path = self._get_project_dir(project_id)
            
            if os.path.exists(project_path):
                for root, _, files in os.walk(project_path):
                    if "node_modules" in root or ".git" in root or "dist" in root or ".next" in root:
                        continue
                    
                    for file in files:
                        if file.endswith(('.png', '.jpg', '.jpeg', '.gif', '.ico', '.woff', '.woff2', '.ttf', '.eot', '.json')):
                            continue
                            
                        full_path = os.path.join(root, file)
                        rel_path = os.path.relpath(full_path, project_path).replace("\\", "/")
                        
                        try:
                            with open(full_path, "r", encoding="utf-8") as f:
                                content = f.read()
                                disk_files[rel_path] = {
                                    "content": content,
                                    "language": rel_path.split('.')[-1]
                                }
                        except Exception:
                            pass
            
            merged_files = {**project.files, **disk_files}

            return {
                "files": merged_files,
                "dependencyGraph": project.dependency_graph,
                "userIntent": project.user_intent,
                "framework": project.framework,
                "total_tokens": project.total_tokens,
                "token_usage": project.token_usage,
                "reasoning": project.reasoning,
                "plan_summary": project.plan_summary,
                "design_tokens": project.design_tokens,
                "mock_data": project.mock_data,
                "copy_data": project.copy_data,
                "seo_report": project.seo_report,
                "images_to_generate": project.images_to_generate
            }
        except Exception as e:
            print(f"Error reading project {project_id}: {e}")
            return None

project_store = ProjectStore()
