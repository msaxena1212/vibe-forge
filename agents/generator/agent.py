from langchain_core.messages import SystemMessage, HumanMessage
from utils.llm import get_llm, extract_tokens
from graph.state import CodebaseState
import json
import os

async def run_generator(state: CodebaseState):
    """
    Generate functional React components and configurations.
    """
    print("\n=== [GENERATOR STARTING] ===")
    llm = get_llm()
    plan = state.get("plan", {})
    files_to_create = plan.get("files", [])
    
    generated_files = state.get("files", {}).copy()
    total_tokens = state.get("total_tokens", 0)
    
    # Load prompt
    current_dir = os.path.dirname(os.path.abspath(__file__))
    prompt_path = os.path.join(current_dir, "prompt.md")
    
    with open(prompt_path, "r", encoding="utf-8") as f:
        system_prompt_template = f.read()

    total_gen_tokens = 0
    proposed_patches = []
    
    for file_info in files_to_create:
        path = file_info.get("path")
        description = file_info.get("description")
        
        # SKIP GENERATION IF ALREADY HANDLED
        if path in generated_files and generated_files[path].get("lastEditedBy") in ["backend_architect", "react_specialist"]:
            print(f"Skipping generation for {path} (already handled)")
            continue

        print(f"Generating {path}...")
        history = state.get("messages", [])
        design_tokens = state.get("design_tokens", {})
        mock_data = state.get("mock_data", {})
        copy_data = state.get("copy_data", {})
        
        # ELITE: Inject remote URLs for visibility in preview
        generated_images = {
            img.get("path", "image"): {
                "local_path": img.get("local_path"),
                "url": img.get("url"), # Capture remote URL for src tags
                "description": img.get("description") or img.get("prompt")
            } for img in state.get("images_to_generate", []) if img.get("status") == "fulfilled"
        }
        
        reasoning = state.get("reasoning", "")
        plan_summary = state.get("plan_summary", "")
        user_intent = state.get("userIntent", "high-end")

        import re
        current_context = ""
        if "src/App.jsx" in generated_files:
             current_context += f"\n\n[REFERENCE FILE: src/App.jsx]\n{generated_files['src/App.jsx']['content']}\n[END REFERENCE]"
        
        components_created = [k for k in generated_files.keys() if isinstance(k, str) and "src/components/" in k]
        if components_created:
            current_context += f"\n\n[EXISTING COMPONENTS]: {', '.join(components_created)}"   

        messages = [
            SystemMessage(content=system_prompt_template)
        ] + history + [
            HumanMessage(content=f"Generate the file: {path}\nDescription: {description}\n\nProject Reasoning: {reasoning}\nTechnical Plan: {plan_summary}\n\nExisting State: {list(generated_files.keys())}\nDesign Tokens: {json.dumps(design_tokens)}\nMock Data: {json.dumps(mock_data)}\nCopy Data: {json.dumps(copy_data)}\nAvailable Assets: {json.dumps(generated_images)}{current_context}\n\n[LOGIC INJECTION]: You MUST generate explicitly styled components. Use the remote 'url' for image src attributes for instant preview visibility. Use Tailwind for structure. Output raw JSON.")
        ]
        
        try:
            from utils.llm import resilient_call
            response = await resilient_call(llm.ainvoke, messages, agent_name="generator")
            tokens = extract_tokens(response)
            total_gen_tokens += tokens
            content = response.content
            
            # Clean and parse JSON
            content = content.strip()
            if content.startswith("```json"):
                content = content[7:]
            if content.endswith("```"):
                content = content[:-3]
            content = content.strip()
            
            from utils.formatter import parse_json_dict
            response_json = parse_json_dict(content)
            operations = response_json.get("operations", [])
            
            for op in operations:
                op_path = op.get("path")
                op_content = op.get("content")
                
                if not op_path or not op_content:
                    continue
                
                # PATH HYGIENE: Flat structure enforcement
                clean_path = op_path.replace("\\", "/").strip("./")
                
                # Suppress deep backend folders at root
                if clean_path.startswith(("services/", "server/", "backend/")):
                    print(f"[PATH SUPPRESSION] Moving {clean_path} to src/{clean_path}")
                    clean_path = f"src/{clean_path}"
                
                # Update State
                generated_files[clean_path] = {
                    "content": op_content,
                    "lastEditedBy": "generator"
                }
                print(f"[GENERATOR] VFS Integrated: {clean_path}")

                proposed_patches.append({
                    "op": op.get("type", "create_file"),
                    "path": clean_path,
                    "content": op_content,
                    "language": clean_path.split('.')[-1],
                    "description": op.get("description", "")
                })

        except Exception as e:
            print(f"[ERROR] generating {path}: {e}")

    # Return updated files AND patches
    return {
        "files": generated_files,
        "proposed_patches": proposed_patches,
        "current_step": "generation_complete", 
        "total_tokens": total_gen_tokens,
        "token_usage": {"generator": total_gen_tokens},
        "model_calls": 1
    }
