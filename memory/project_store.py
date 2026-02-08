from sqlmodel import select
from typing import Dict, Any, Optional, List
from datetime import datetime
import os
from utils.db import get_db_engine
from memory.models import Project, ChatMessage
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import sessionmaker

class ProjectStore:
    def __init__(self):
        self._session_maker = None

    async def get_session_maker(self):
        if not self._session_maker:
            engine = await get_db_engine()
            self._session_maker = sessionmaker(
                engine, class_=AsyncSession, expire_on_commit=False
            )
        return self._session_maker

    def async_session(self):
        # We need to return an async context manager, but we need to await get_session_maker first.
        # This is tricky because __call__ or property cannot be async easily in this pattern.
        # We will change the usage pattern in methods to await get_session_maker()
        pass

    async def save_snapshot(self, user_intent: str, state: Dict[str, Any], project_id: Optional[str] = None) -> str:
        session_maker = await self.get_session_maker()
        async with session_maker() as session:
            if project_id:
                statement = select(Project).where(Project.id == project_id)
                result = await session.execute(statement)
                project = result.scalar_one_or_none()
                
                if project:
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
                    project.updated_at = datetime.utcnow()
                    session.add(project)
                    await session.commit()
                    return project.id

            # Create new if no ID or ID not found
            project = Project(
                id=project_id if project_id else str(uuid.uuid4()),
                user_intent=user_intent,
                description=state.get("plan", {}).get("plan_summary"),
                framework=state.get("framework", "vanilla"),
                status="completed",
                files=state.get("files", {}),
                dependency_graph=state.get("dependencyGraph", {}),
                total_tokens=state.get("total_tokens", 0),
                token_usage=state.get("token_usage", {}),
                reasoning=state.get("reasoning"),
                plan_summary=state.get("plan_summary"),
                design_tokens=state.get("design_tokens", {}),
                mock_data=state.get("mock_data", {}),
                copy_data=state.get("copy_data", {}),
                seo_report=state.get("seo_report", {}),
                images_to_generate=state.get("images_to_generate", [])
            )
            session.add(project)
            await session.commit()
            await session.refresh(project)
            return project.id

    async def add_chat_message(self, project_id: str, role: str, content: str) -> str:
        session_maker = await self.get_session_maker()
        async with session_maker() as session:
            msg = ChatMessage(
                project_id=project_id,
                role=role,
                content=content
            )
            session.add(msg)
            await session.commit()
            await session.refresh(msg)
            return msg.id

    async def get_history(self) -> List[Project]:
        session_maker = await self.get_session_maker()
        async with session_maker() as session:
            statement = select(Project).order_by(Project.created_at.desc())
            result = await session.execute(statement)
            return result.scalars().all()

    async def get_chat_messages(self, project_id: str) -> List[ChatMessage]:
        session_maker = await self.get_session_maker()
        async with session_maker() as session:
            statement = select(ChatMessage).where(ChatMessage.project_id == project_id).order_by(ChatMessage.created_at.asc())
            result = await session.execute(statement)
            return result.scalars().all()

    async def get_latest(self, project_id: str) -> Optional[Dict]:
        session_maker = await self.get_session_maker()
        async with session_maker() as session:
            statement = select(Project).where(Project.id == project_id)
            result = await session.execute(statement)
            project = result.scalar_one_or_none()
            
            if project:
                # ============================================================
                # OLD CODE (Pre-VFS): ACTIVE SYNC - Read from disk to merge with DB
                # VFS: Files are now stored in browser IndexedDB. No server disk.
                # ============================================================
                # disk_files = {}
                # project_path = os.path.abspath(f"frontend/p/{project_id}")
                #
                # if os.path.exists(project_path):
                #     for root, _, files in os.walk(project_path):
                #         if "node_modules" in root or ".git" in root or "dist" in root or ".next" in root:
                #             continue
                #
                #         for file in files:
                #             if file.endswith(('.png', '.jpg', '.jpeg', '.gif', '.ico', '.woff', '.woff2', '.ttf', '.eot')):
                #                 continue
                #
                #             full_path = os.path.join(root, file)
                #             rel_path = os.path.relpath(full_path, project_path).replace("\\", "/")
                #
                #             try:
                #                 with open(full_path, "r", encoding="utf-8") as f:
                #                     content = f.read()
                #                     disk_files[rel_path] = {
                #                         "content": content,
                #                         "language": rel_path.split('.')[-1]
                #                     }
                #             except Exception:
                #                 pass # Skip binary or unreadable files
                #
                # # Merge: Disk takes precedence over DB
                # merged_files = {**project.files, **disk_files}
                # ============================================================

                # NEW CODE (VFS): DB-only file loading (no disk merge)
                merged_files = project.files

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
            return None

project_store = ProjectStore()
