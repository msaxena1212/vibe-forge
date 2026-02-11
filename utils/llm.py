# ============================================================
# ORIGINAL IMPLEMENTATION - GOOGLE GEMINI (COMMENTED OUT)
# ============================================================
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_core.messages import SystemMessage, HumanMessage
import os
from dotenv import load_dotenv

load_dotenv()

import yaml

def get_llm(model_name: str = None, agent_name: str = "planner"):
    """
    Factory to get the LLM instance.
    Uses Google Gemini.
    """
    api_key = os.getenv("GOOGLE_API_KEY")
    if not api_key:
        print("Warning: GOOGLE_API_KEY not found in environment.")
        return None

    # Load config if model_name not explicit
    if not model_name:
        try:
            # Robustly resolve path relative to this file
            base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
            config_path = os.path.join(base_dir, "configs", "models.yaml")

            with open(config_path, "r") as f:
                config = yaml.safe_load(f)
                model_name = config.get("models", {}).get(agent_name, "models/gemini-1.5-flash")
        except Exception as e:
            print(f"Warning: Could not load models.yaml, defaulting to gemini-1.5-flash. Error: {e}")
            model_name = "models/gemini-2.5-flash"

    return ChatGoogleGenerativeAI(
        model=model_name,
        google_api_key=api_key,
        max_retries=10,
        timeout=60
    )

# ============================================================
# NEW IMPLEMENTATION - GROQ (ACTIVE)
# ============================================================
# from langchain_groq import ChatGroq  # CHANGED: New import for Groq
# from langchain_core.messages import SystemMessage, HumanMessage
# import os
# from dotenv import load_dotenv

# load_dotenv()

# import yaml

# def get_llm(model_name: str = None, agent_name: str = "planner"):
#     """
#     Factory to get the LLM instance.
#     Uses Groq (fast inference with open-source models).

#     CHANGED: Switched from Google Gemini to Groq
#     - API Key: GROQ_API_KEY (instead of GOOGLE_API_KEY)
#     - Default Model: llama-3.3-70b-versatile (instead of gemini-1.5-flash)
#     - Package: langchain-groq (instead of langchain-google-genai)
#     """
#     # CHANGED: Get GROQ_API_KEY instead of GOOGLE_API_KEY
#     api_key = os.getenv("GROQ_API_KEY")
#     if not api_key:
#         print("Warning: GROQ_API_KEY not found in environment.")
#         print("Get your API key from: https://console.groq.com/keys")
#         return None

#     # Load config if model_name not explicit
#     if not model_name:
#         try:
#             # Robustly resolve path relative to this file
#             base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
#             config_path = os.path.join(base_dir, "configs", "models.yaml")

#             with open(config_path, "r") as f:
#                 config = yaml.safe_load(f)
#                 # CHANGED: Default model is now llama-3.3-70b-versatile
#                 model_name = config.get("models", {}).get(agent_name, "llama-3.3-70b-versatile")
#         except Exception as e:
#             print(f"Warning: Could not load models.yaml, defaulting to llama-3.3-70b-versatile. Error: {e}")
#             # CHANGED: Default fallback model
#             model_name = "llama-3.3-70b-versatile"

#     # CHANGED: Return ChatGroq instance instead of ChatGoogleGenerativeAI
#     return ChatGroq(
#         model=model_name,
#         groq_api_key=api_key,  # CHANGED: groq_api_key parameter
#         max_retries=10,
#         timeout=60,
#         temperature=0,  # ADDED: For deterministic outputs (recommended for code generation)
#         max_tokens=8192  # ADDED: Control output length
#     )

async def resilient_call(ainvoke_fn, messages, agent_name: str = "unknown"):
    """
    Enhanced wrapper to handle LLM errors with retries AND model fallback.
    
    Fallback chain for token limit errors:
    1. Primary model (from config)
    2. models/gemini-2.5-flash (higher token limit)
    3. models/gemini-2.5-pro (highest token limit)
    4. models/gemini-2.0-flash-exp (experimental, high limits)
    5. models/gemini-2.0-flash-lite (lightweight fallback)
    """
    import asyncio
    from tenacity import retry, stop_after_attempt, wait_exponential, retry_if_exception_type
    import httpx
    from langchain_google_genai.chat_models import ChatGoogleGenerativeAIError
    
    def is_token_limit_error(error: Exception) -> bool:
        """Check if error is due to token limits."""
        error_str = str(error).lower()
        return (
            "exceeds the maximum number of tokens" in error_str or
            ("token count" in error_str and "exceeds" in error_str) or
            "invalid_argument" in error_str and "token" in error_str
        )
    
    @retry(
        stop=stop_after_attempt(5),
        wait=wait_exponential(multiplier=1, min=2, max=10),
        retry=retry_if_exception_type((httpx.RemoteProtocolError, httpx.ReadTimeout, httpx.ConnectError)),
        before_sleep=lambda retry_state: print(f"[RETRY] LLM call failed. Attempt {retry_state.attempt_number}. Retrying in {retry_state.next_action.sleep}s...")
    )
    async def _call():
        return await ainvoke_fn(messages)
    
    # Try primary model first
    try:
        return await _call()
    except Exception as primary_error:
        # Check if it's a token limit error
        if is_token_limit_error(primary_error):
            print(f"[FALLBACK] Token limit exceeded for {agent_name}. Trying fallback models...")
            
            # Define fallback models in order of preference
            fallback_models = [
                "models/gemini-2.5-flash",      # Higher token limit than 2.0
                "models/gemini-2.5-pro",        # Highest token limit
                "models/gemini-2.0-flash-exp",  # Experimental with high limits
                "models/gemini-2.0-flash-lite"  # Lightweight fallback
            ]
            
            # Try each fallback model
            for i, fallback_model in enumerate(fallback_models, 1):
                try:
                    print(f"[FALLBACK {i}/{len(fallback_models)}] Trying {fallback_model}...")
                    fallback_llm = get_llm(model_name=fallback_model, agent_name=agent_name)
                    result = await fallback_llm.ainvoke(messages)
                    print(f"[FALLBACK SUCCESS] {fallback_model} succeeded!")
                    return result
                except Exception as fallback_error:
                    if is_token_limit_error(fallback_error):
                        print(f"[FALLBACK {i}/{len(fallback_models)}] {fallback_model} also hit token limit. Trying next...")
                        continue
                    else:
                        print(f"[FALLBACK {i}/{len(fallback_models)}] {fallback_model} failed with different error: {str(fallback_error)[:100]}")
                        continue
            
            # If all fallbacks failed, raise the original error
            print(f"[FALLBACK FAILED] All fallback models exhausted. Raising original error.")
            raise primary_error
        else:
            # Not a token limit error, raise immediately
            raise primary_error


def extract_tokens(response) -> int:
    """
    Robustly extract total tokens from various response metadata formats.
    """
    try:
        # Check usage_metadata first (modern LangChain)
        if hasattr(response, "usage_metadata") and response.usage_metadata:
            usage = response.usage_metadata
            if isinstance(usage, dict):
                return usage.get("total_tokens", 0)
            if hasattr(usage, "total_tokens"):
                return usage.total_tokens

        # Check response_metadata (legacy/alternative)
        if hasattr(response, "response_metadata") and response.response_metadata:
            meta = response.response_metadata
            # If it's a dict
            if hasattr(meta, "get"):
                token_usage = meta.get("token_usage")
                if token_usage and hasattr(token_usage, "get"):
                    return token_usage.get("total_tokens", 0)
            
            # If it's a list (some LangChain versions)
            if isinstance(meta, list):
                for item in meta:
                    if hasattr(item, "get") and "token_usage" in item:
                        token_usage = item.get("token_usage")
                        if token_usage and hasattr(token_usage, "get"):
                            return token_usage.get("total_tokens", 0)
            
    except Exception as e:
        # Warning: Failed to extract tokens: {e}
        pass
    return 0
