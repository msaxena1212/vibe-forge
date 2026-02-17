import asyncio
import os
import sys
import json
from sqlmodel import select

# Add current path to sys.path for imports
current_dir = os.path.dirname(os.path.abspath(__file__))
sys.path.append(current_dir)

from memory.project_store import project_store
from memory.models import Project

async def fetch_all_live_images_fast():
    try:
        session_maker = await project_store.get_session_maker()
        async with session_maker() as session:
            statement = select(Project).order_by(Project.created_at.desc())
            result = await session.execute(statement)
            projects = result.scalars().all()
            
            all_live_images = []
            for p in projects:
                images = p.images_to_generate or []
                for img in images:
                    if img.get("status") == "fulfilled" and img.get("url"):
                        all_live_images.append({
                            "project_id": p.id,
                            "intent": p.user_intent,
                            "path": img.get("path"),
                            "url": img.get("url"),
                            "local_path": img.get("local_path"),
                            "description": img.get("description") or img.get("prompt")
                        })
            
            print(json.dumps({
                "count": len(all_live_images),
                "images": all_live_images
            }, indent=2))

    except Exception as e:
        print(json.dumps({"error": str(e)}))

if __name__ == "__main__":
    asyncio.run(fetch_all_live_images_fast())
