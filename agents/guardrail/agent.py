import os
import json
from graph.state import CodebaseState
from utils.llm import get_llm, resilient_call, extract_tokens
from langchain_core.messages import SystemMessage, HumanMessage
from utils.formatter import parse_json_dict

async def run_guardrail(state: CodebaseState):
    """
    Sanitizes user input for safety, relevance, and malicious intent.
    Acts as a production guardrail for the entire system.
    """
    llm = get_llm()
    user_intent = state.get("userIntent", "")
    
    # Load prompt
    current_dir = os.path.dirname(os.path.abspath(__file__))
    prompt_path = os.path.join(current_dir, "prompt.md")
    
    with open(prompt_path, "r", encoding="utf-8") as f:
        prompt = f.read()

    messages = [
        SystemMessage(content=prompt),
        HumanMessage(content=f"User Intent: {user_intent}")
    ]

    response = await resilient_call(llm.ainvoke, messages, agent_name="guardrail")
    data = parse_json_dict(response.content)
    
    is_safe = data.get("is_safe", True)
    reason = data.get("reason", "")
    category = data.get("category", "safe")
    tokens = extract_tokens(response)

    update = {
        "safety_report": {
            "is_safe": is_safe,
            "reason": reason,
            "category": category
        },
        "total_tokens": tokens,
        "token_usage": {"guardrail": tokens},
        "model_calls": 1
    }

    if not is_safe:
        print(f"[GUARDRAIL] Rejection detected: {category} - {reason}")
        update["current_step"] = "unsafe_request"
        # We also want to inject the reason into reasoning for the UI
        update["reasoning"] = f"⚠️ Input Sanitization: {reason}"
    else:
        print(f"[GUARDRAIL] Input verified as safe ({category}).")
        update["current_step"] = "safe_request"

    return update
