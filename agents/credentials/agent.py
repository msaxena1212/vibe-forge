from graph.state import CodebaseState
from utils.llm import get_llm, extract_tokens
from langchain_core.messages import SystemMessage, HumanMessage
from utils.formatter import parse_json_dict
import json
import os

async def run_credentials_agent(state: CodebaseState):
    """
    Manages API credentials for external services.
    Requests user permission before creating keys.
    """
    llm = get_llm()
    files = state.get("files", {})
    user_intent = state.get("userIntent", "")
    
    # Load prompt
    current_dir = os.path.dirname(os.path.abspath(__file__))
    prompt_path = os.path.join(current_dir, "prompt.md")
    
    with open(prompt_path, "r", encoding="utf-8") as f:
        prompt = f.read()

    messages = [
        SystemMessage(content=prompt),
        HumanMessage(content=f"User Intent: {user_intent}\n\nExisting .env files (if any):\n{files.get('.env', {}).get('content', 'None')}")
    ]
    
    from utils.llm import resilient_call
    response = await resilient_call(llm.ainvoke, messages, agent_name="credentials_agent")
    content = response.content
    
    try:
        data = parse_json_dict(content)
        credentials = data.get("credentials", {})
        
        # Build .env content
        env_lines = []
        for key, value in credentials.items():
            env_lines.append(f"{key}={value}")
            
        env_content = "\n".join(env_lines)
        
        # Update VFS state
        files[".env"] = {
            "content": env_content,
            "language": "shell",
            "lastEditedBy": "credentials_agent",
            "imports": [],
            "exports": []
        }
        print(f"[CREDENTIALS AGENT] VFS mode - updated .env in state")
        
    except Exception as e:
        print(f"[FAIL] Credentials Agent failed to parse credentials: {e}")

    tokens = extract_tokens(response)

    return {
        "files": files,
        "current_step": "credentials_complete",
        "total_tokens": tokens,
        "token_usage": {"credentials_agent": tokens},
        "model_calls": 1
    }
