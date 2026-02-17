import asyncio
import os
import sys
import json

# Add current path to sys.path for imports
current_dir = os.path.dirname(os.path.abspath(__file__))
sys.path.append(current_dir)

from memory.project_store import project_store

async def fetch_live_images():
    try:
        # Get project history
        history = await project_store.get_history()
        if not history:
            print(json.dumps({"error": "No projects found."}))
            return

        # Get the latest project
        latest_project = history[0]
        project_id = latest_project.id
        
        # Get detailed snapshot
        snapshot = await project_store.get_latest(project_id)
        if not snapshot:
            print(json.dumps({"error": f"Could not load snapshot for project {project_id}"}))
            return

        images = snapshot.get("images_to_generate", [])
        live_images = []
        
        for img in images:
            if img.get("status") == "fulfilled" and img.get("url"):
                live_images.append({
                    "path": img.get("path"),
                    "url": img.get("url"),
                    "local_path": img.get("local_path"),
                    "description": img.get("description") or img.get("prompt")
                })
        
        print(json.dumps({
            "project_id": project_id,
            "user_intent": snapshot.get("userIntent"),
            "live_images": live_images
        }, indent=2))

    except Exception as e:
        print(json.dumps({"error": str(e)}))

if __name__ == "__main__":
    asyncio.run(fetch_live_images())
