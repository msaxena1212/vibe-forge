"""
Safety guard utility to prevent inappropriate requests from reaching heavy workflows.
"""

def is_generation_request(intent: str) -> tuple[bool, str | None]:
    """
    Lightweight check to determine if a request is appropriate for generation.
    
    Args:
        intent: The user's input/request
        
    Returns:
        (is_valid, suggested_endpoint): 
            - is_valid: True if this is a valid generation request
            - suggested_endpoint: Alternative endpoint if invalid, None if valid
    """
    # Normalize
    intent_lower = intent.lower().strip()
    
    # Empty or very short requests
    if len(intent_lower) < 5:
        return False, "/api/v1/chat"
    
    # Greeting patterns
    greetings = [
        "hello", "hi", "hey", "heyaa", "sup", "yo", "greetings",
        "good morning", "good afternoon", "good evening",
        "what's up", "whats up", "wassup"
    ]
    if intent_lower in greetings:
        return False, "/api/v1/chat"
    
    # Question patterns (non-generation)
    question_starters = [
        "what", "how", "why", "when", "where", "who", 
        "can you explain", "tell me", "do you", "are you",
        "is it", "can i", "should i"
    ]
    if any(intent_lower.startswith(q) for q in question_starters):
        # Exception: "how to build/create" is generation
        if any(keyword in intent_lower for keyword in ["build", "create", "make", "develop"]):
            return True, None
        return False, "/api/v1/chat"
    
    # Generation keywords (strong signals)
    generation_keywords = [
        "create", "build", "make", "generate", "design", "develop",
        "app", "application", "website", "landing page", "dashboard",
        "component", "page", "site", "platform", "system",
        "todo", "ecommerce", "blog", "portfolio", "admin panel"
    ]
    if any(keyword in intent_lower for keyword in generation_keywords):
        return True, None
    
    # Modification keywords (should go to edit)
    modification_keywords = ["fix", "update", "change", "modify", "edit", "refactor", "improve"]
    if any(keyword in intent_lower for keyword in modification_keywords):
        return False, "/api/v1/edit"
    
    # Debug keywords
    debug_keywords = ["debug", "error", "bug", "issue", "problem", "broken", "not working"]
    if any(keyword in intent_lower for keyword in debug_keywords):
        return False, "/api/v1/debug"
    
    # Default: if unclear, suggest action endpoint for proper analysis
    return False, "/api/v1/action"


def get_rejection_message(intent: str, suggested_endpoint: str) -> dict:
    """
    Generate a helpful error message for rejected requests.
    
    Args:
        intent: The user's input
        suggested_endpoint: The recommended endpoint
        
    Returns:
        Error response dictionary
    """
    endpoint_name = suggested_endpoint.split('/')[-1]
    
    messages = {
        "chat": "This looks like a conversation or question, not a generation request.",
        "edit": "This looks like a modification request. Use the edit endpoint for existing projects.",
        "debug": "This looks like a debugging request. Use the debug endpoint for error fixes.",
        "action": "This request is unclear. Use the action endpoint to analyze your intent first."
    }
    
    return {
        "error": "Invalid request for generation endpoint",
        "message": messages.get(endpoint_name, "This doesn't appear to be a generation request."),
        "your_input": intent,
        "suggested_endpoint": suggested_endpoint,
        "hint": "The /generate endpoint is for creating new applications, websites, or components. For other requests, use the suggested endpoint or /action for intent analysis."
    }
