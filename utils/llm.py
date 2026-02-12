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
            model_name = "models/gemini-1.5-flash"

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
            ("invalid_argument" in error_str and "token" in error_str) or
            "context_window_exceeded" in error_str
        )

    def is_rate_limit_error(error: Exception) -> bool:
        """Check if error is due to rate limits (429)."""
        error_str = str(error).lower()
        return (
            "429" in error_str or
            "resource_exhausted" in error_str or
            "rate_limit_reached" in error_str or
            "too many requests" in error_str
        )
    
    @retry(
        stop=stop_after_attempt(5),
        wait=wait_exponential(multiplier=2, min=4, max=60),
        retry=retry_if_exception_type((
            httpx.RemoteProtocolError, 
            httpx.ReadTimeout, 
            httpx.ConnectError,
            # Also retry on rate limit errors with exponential backoff
            Exception 
        )),
        before_sleep=lambda retry_state: print(f"[RETRY] LLM call failed ({agent_name}). Attempt {retry_state.attempt_number}. Retrying in {retry_state.next_action.sleep}s...")
    )
    async def _call():
        try:
            return await ainvoke_fn(messages)
        except Exception as e:
            # If it's a rate limit error, we want to retry (tenacity handles this via the retry check above)
            if is_rate_limit_error(e):
                raise e
            # If it's a token limit error, we DON'T retry here, we let it bubble up to the fallback logic
            if is_token_limit_error(e):
                raise e
            # Other errors also bubble up
            raise e
    
    # Try primary model first
    try:
        return await _call()
    except Exception as primary_error:
        # Check if it's an error that warrants a model fallback
        should_fallback = is_token_limit_error(primary_error) or is_rate_limit_error(primary_error)
        
        if should_fallback:
            reason = "Token limit" if is_token_limit_error(primary_error) else "Rate limit"
            print(f"[FALLBACK] {reason} exceeded for {agent_name} ({primary_error}). Trying fallback models...")
            
            # Define fallback models in order of preference
            # Correcting names to actual gemini models
            fallback_models = [
                "models/gemini-2.0-flash",      # Standard fast model
                "models/gemini-1.5-pro",        # High capacity pro model
                "models/gemini-1.5-flash",      # Solid fallback
                "models/gemini-2.0-flash-lite", # Lightweight
            ]
            
            # Remove current model from fallbacks if it's there
            current_model = getattr(ainvoke_fn, "__self__", None)
            if current_model and hasattr(current_model, "model"):
                fallback_models = [m for m in fallback_models if m != current_model.model]

            # Try each fallback model
            for i, fallback_model in enumerate(fallback_models, 1):
                try:
                    print(f"[FALLBACK {i}/{len(fallback_models)}] Trying {fallback_model}...")
                    fallback_llm = get_llm(model_name=fallback_model, agent_name=agent_name)
                    
                    # Use a simpler retry for fallback attempts
                    @retry(
                        stop=stop_after_attempt(3),
                        wait=wait_exponential(multiplier=2, min=2, max=10),
                        retry=retry_if_exception_type(Exception)
                    )
                    async def _fallback_invoke():
                        return await fallback_llm.ainvoke(messages)
                        
                    result = await _fallback_invoke()
                    print(f"[FALLBACK SUCCESS] {fallback_model} succeeded!")
                    return result
                except Exception as fallback_error:
                    if is_token_limit_error(fallback_error) or is_rate_limit_error(fallback_error):
                        reason = "Token limit" if is_token_limit_error(fallback_error) else "Rate limit"
                        print(f"[FALLBACK {i}/{len(fallback_models)}] {fallback_model} also hit {reason}. Trying next...")
                        continue
                    else:
                        print(f"[FALLBACK {i}/{len(fallback_models)}] {fallback_model} failed with different error: {str(fallback_error)[:100]}")
                        continue
            
            # If all fallbacks failed, raise the original error
            print(f"[FALLBACK FAILED] All fallback models exhausted. Raising original error.")
            raise primary_error
        else:
            # Not a token/rate limit error, and already retried 5 times via @retry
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
