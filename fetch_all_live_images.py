import asyncio
import os
import sys
import json

# Add current path to sys.path for imports
current_dir = os.path.dirname(os.path.abspath(__file__))
sys.path.append(current_dir)

from memory.project_store import project_store

async def fetch_all_live_images():
    try:
        # Get project history
        history = await project_store.get_history()
        if not history:
            print(json.dumps({"error": "No projects found."}))
            return

        all_live_images = []
        
        for project in history:
            # Get detailed snapshot
            snapshot = await project_store.get_latest(project.id)
            if not snapshot:
                continue

            images = snapshot.get("images_to_generate", [])
            for img in images:
                if img.get("status") == "fulfilled" and img.get("url"):
                    all_live_images.append({
                        "project_id": project.id,
                        "project_intent": snapshot.get("userIntent"),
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
    asyncio.run(fetch_all_live_images())
