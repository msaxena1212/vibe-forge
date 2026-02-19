from graph.state import CodebaseState
from utils.llm import get_llm, extract_tokens
from langchain_core.messages import SystemMessage, HumanMessage
from utils.formatter import parse_json_dict
from utils.scraper import get_images # NEW: Multi-source Integration
import json
import re
import os

async def run_fetch_images(state: CodebaseState):
    """
    Sourcing visual assets for the project using live scraping.
    """
    llm = get_llm()
    images_to_generate = state.get("images_to_generate", [])
    user_intent = state.get("userIntent", "")
    
    # Load prompt
    current_dir = os.path.dirname(os.path.abspath(__file__))
    prompt_path = os.path.join(current_dir, "prompt.md")
    
    with open(prompt_path, "r", encoding="utf-8") as f:
        prompt = f.read()

    messages = [
        SystemMessage(content=prompt),
        HumanMessage(content=f"User Intent: {user_intent}\nImages to Source: {json.dumps(images_to_generate)}")
    ]
    
    from utils.llm import resilient_call
    response = await resilient_call(llm.ainvoke, messages, agent_name="fetch_images")
    content = response.content
    
    keyword_assets = []
    try:
        data = parse_json_dict(content)
        keyword_assets = data.get("assets", [])
    except Exception as e:
        print(f"[FAIL] Fetch Images failed to parse keyword assets: {e}")

    tokens = extract_tokens(response)
    updated_images = []
    
    # LIVE FULFILLMENT: Iterate and scrape
    for asset in keyword_assets:
        img_path = asset.get("path", "assets/image.jpg")
        search_query = asset.get("search_query", "modern photography")
        img_desc = asset.get("description", "")
        
        print(f"[FETCH IMAGES] Searching multi-source for: '{search_query}'")
        scraped_urls = await get_images(search_query, count=1)
        
        if scraped_urls:
            img_url = scraped_urls[0]
        else:
            # FALLBACK: Use LoremFlickr if scraper fails
            safe_query = search_query.replace(" ", ",")
            img_url = f"https://loremflickr.com/1280/800/{safe_query}"
            print(f"[FETCH IMAGES] Scraper failed. Falling back to LoremFlickr for '{search_query}'")
        
        # Determine local path for consistency
        local_filename = os.path.basename(img_path)
        local_path = f"public/assets/{local_filename}"
        
        updated_images.append({
            "path": img_path,
            "prompt": img_desc,
            "url": img_url,
            "status": "fulfilled",
            "local_path": local_path,
            "data_uri": None
        })
        print(f"[FETCH IMAGES] Fulfilled asset {img_path} with URL: {img_url}")

    # Ingest URLs into plan mock_data if available
    plan = state.get("plan", {})
    mock_data = plan.get("mock_data", {})
    
    if mock_data:
        # Create a mapping of path -> url
        url_map = {img["path"]: img["url"] for img in updated_images}
        
        # Helper to recursively replace placeholders
        def inject_urls(obj):
            if isinstance(obj, dict):
                return {k: inject_urls(v) for k, v in obj.items()}
            elif isinstance(obj, list):
                return [inject_urls(i) for i in obj]
            elif isinstance(obj, str):
                # If the string matches a path or ends with a path, replace it
                for path, url in url_map.items():
                    if obj == path or obj.endswith(f"/{path}") or obj.endswith(path):
                        return url
                return obj
            return obj

        plan["mock_data"] = inject_urls(mock_data)

    return {
        "images_to_generate": updated_images,
        "plan": plan,
        "mock_data": plan.get("mock_data", {}),
        "current_step": "assets_fulfilled",
        "total_tokens": tokens,
        "token_usage": {"fetch_images": tokens},
        "model_calls": 1
    }
