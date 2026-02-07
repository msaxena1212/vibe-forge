import os
import json
from graph.state import CodebaseState
from utils.vector_store import VectorStore

async def log_success_experience(state: CodebaseState):
    """
    Indexes a successful project generation as a 'Blueprint' for future reference.
    """
    vs = VectorStore()
    project_id = state.get("project_id", "unknown")
    user_intent = state.get("userIntent", "")
    plan_summary = state.get("plan_summary", "")
    reasoning = state.get("reasoning", "")
    framework = state.get("framework", "react")
    
    if not user_intent:
        return

    print(f"[ExperienceLogger] Indexing successful project: {project_id}")
    
    # 1. Index the Blueprint (Technical Plan + Reasoning)
    blueprint_content = f"Project Type: {framework}\nReasoning: {reasoning}\nPlan: {plan_summary}"
    blueprint_metadata = {
        "project_id": project_id,
        "type": "blueprint",
        "framework": framework,
        "intent": user_intent
    }
    
    vs.add_documents(
        documents=[blueprint_content],
        metadatas=[blueprint_metadata],
        collection_name="experience_index"
    )
    
    try:
        # 2. Index specialized UI patterns (Optional: filter for important files)
        files = state.get("files") or {}
        for path, data in files.items():
            if "components/" in path or path == "src/App.jsx":
                 vs.add_documents(
                     documents=[data['content']],
                     metadatas=[{
                         "project_id": project_id,
                         "type": "component",
                         "path": path,
                         "intent": user_intent
                     }],
                     collection_name="ui_patterns"
                 )
    except Exception as e:
        print(f"[ExperienceLogger] UI pattern indexing failed: {e}")

async def log_error_resolution(state: CodebaseState, diagnostic: str, fix_instructions: str):
    """
    Indexes a successful bug fix for future reference.
    """
    vs = VectorStore()
    project_id = state.get("project_id", "unknown")
    
    print(f"[ExperienceLogger] Indexing error resolution for project: {project_id}")
    
    res_content = f"Error: {diagnostic}\nResolution: {fix_instructions}"
    res_metadata = {
        "project_id": project_id,
        "type": "error_resolution",
        "diagnostic": diagnostic[:500] # Truncate for metadata
    }
    
    vs.add_documents(
        documents=[res_content],
        metadatas=[res_metadata],
        collection_name="error_resolutions"
    )
