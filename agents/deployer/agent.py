from graph.state import CodebaseState
from utils.mcp_client import MCPClient
import os
import logging

logger = logging.getLogger(__name__)

async def run_deployer(state: CodebaseState):
    print("\n=== [DEPLOYER STARTING] ===")
    
    mcp_config = state.get("mcp_config") or {}
    if not mcp_config:
        print("[DEPLOYER] No MCP configuration provided. Skipping deployment.")
        return {"current_step": "complete", "logs": [{"source": "deployer", "content": "No MCP config. Skipping."}]}

    mcp = MCPClient(mcp_config)
    project_id = state.get("project_id")
    project_path = f"frontend/p/{project_id}"
    
    logs = []

    # 1. Supabase Provisioning
    try:
        print(f"[DEPLOYER] Provisioning Supabase for {project_id}...")
        sb_result = await mcp.supabase_provision(project_id)
        logs.append({"source": "deployer", "content": f"Supabase provisioned: {sb_result.get('project_url', 'Success')}"})
        state["supabase_config"] = sb_result
    except Exception as e:
        print(f"[DEPLOYER] Supabase provisioning failed: {e}")
        logs.append({"source": "error", "content": f"Supabase failed: {str(e)}"})

    # 2. GitHub Deployment
    try:
        print(f"[DEPLOYER] Creating GitHub repository for {project_id}...")
        repo_result = await mcp.github_create_repo(project_id)
        repo_url = repo_result.get("ssh_url") or repo_result.get("html_url")
        
        if repo_url:
            print(f"[DEPLOYER] Pushing code to {repo_url}...")
            push_result = await mcp.github_push(project_id, project_path)
            logs.append({"source": "deployer", "content": f"Deplopyed to GitHub: {repo_url}"})
            state["deployment_url"] = repo_url
    except Exception as e:
        print(f"[DEPLOYER] GitHub deployment failed: {e}")
        logs.append({"source": "error", "content": f"GitHub failed: {str(e)}"})

    # --- EXPERIENCE LOGGING (Optimization) ---
    try:
        from utils.experience_logger import log_success_experience
        await log_success_experience(state)
    except Exception as e:
        print(f"[DEPLOYER] Experience logging failed: {e}")

    return {
        "current_step": "complete",
        "deployment_url": state.get("deployment_url") or "",
        "supabase_config": state.get("supabase_config") or {},
        "logs": logs or []
    }
