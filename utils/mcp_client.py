import httpx
import logging
import os
from typing import Dict, Any, Optional

logger = logging.getLogger(__name__)

class MCPClient:
    """Client for interacting with MCP servers provided by the user."""
    
    def __init__(self, config: Dict[str, Any]):
        self.config = config
        self.servers = config.get("servers", {})

    async def call_tool(self, server_name: str, tool_name: str, arguments: Dict[str, Any] = None) -> Dict[str, Any]:
        """Calls a tool on a specific MCP server via its HTTP endpoint."""
        server = self.servers.get(server_name)
        if not server:
            raise ValueError(f"MCP Server '{server_name}' not found in configuration.")
            
        url = server.get("url")
        if not url:
            raise ValueError(f"URL for MCP Server '{server_name}' is missing.")

        # Note: This is an implementation assumes the user's provided URLs are the base for an MCP HTTP bridge.
        # If they are standard MCP endpoints, we might need a more specific SSE/JSON-RPC client.
        # For now, we follow a standard HTTP POST pattern for tool execution if provided.
        
        async with httpx.AsyncClient() as client:
            try:
                # Construct MCP-style request
                payload = {
                    "method": "tools/call",
                    "params": {
                        "name": tool_name,
                        "arguments": arguments or {}
                    }
                }
                
                response = await client.post(url, json=payload, timeout=30.0)
                response.raise_for_status()
                return response.json()
            except Exception as e:
                logger.error(f"Failed to call MCP tool {tool_name} on {server_name}: {e}")
                raise

    # Supabase Integrations
    async def supabase_provision(self, project_name: str) -> Dict[str, Any]:
        """Provisions a database via Supabase MCP."""
        return await self.call_tool("supabase", "provision_project", {"name": project_name})

    # GitHub Integrations
    async def github_push(self, repo_name: str, local_path: str, message: str = "Initial commit from Vibe") -> Dict[str, Any]:
        """Pushes code to GitHub via GitHub MCP."""
        # This assumes the GitHub MCP server has tools for repository management
        return await self.call_tool("Github", "push_directory", {
            "name": repo_name,
            "path": local_path,
            "message": message
        })
        
    async def github_create_repo(self, repo_name: str, private: bool = True) -> Dict[str, Any]:
        """Creates a repository via GitHub MCP."""
        return await self.call_tool("Github", "create_repository", {
            "name": repo_name,
            "private": private
        })

    # Docs Integrations
    async def langchain_search(self, query: str) -> Dict[str, Any]:
        """Searches LangChain documentation via MCP."""
        return await self.call_tool("docs-langchain", "search", {"query": query})
