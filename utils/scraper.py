import httpx
import asyncio
import random
import os
from typing import List, Optional

async def get_pexels_images(query: str, count: int = 1) -> List[str]:
    """Scrapes images from Pexels API if key is available."""
    api_key = os.environ.get("PEXELS_API_KEY")
    if not api_key:
        return []
    
    url = f"https://api.pexels.com/v1/search?query={query.replace(' ', '+')}&per_page={count + 5}"
    headers = {"Authorization": api_key}
    
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.get(url, headers=headers)
            if response.status_code == 200:
                data = response.json()
                return [p.get("src", {}).get("large") for p in data.get("photos", []) if p.get("src", {}).get("large")][:count]
    except Exception as e:
        print(f"[PEXELS ERROR] {e}")
    return []

async def get_images(query: str, count: int = 1) -> List[str]:
    """
    Multi-source image fetcher with cascading fallbacks.
    1. Unsplash (NAPI)
    2. Pexels (API - requires key)
    3. LoremFlickr (Guaranteed Fallback)
    """
    # 1. Try Unsplash
    urls = await get_unsplash_images(query, count)
    if urls:
        return urls

    # 2. Try Pexels
    urls = await get_pexels_images(query, count)
    if urls:
        return urls

    # 3. Final Fallback: LoremFlickr
    print(f"[SCRAPER] All scrapers failed for '{query}'. Using LoremFlickr fallback.")
    safe_query = query.replace(" ", ",")
    return [f"https://loremflickr.com/1280/800/{safe_query}?lock={random.randint(1, 1000)}" for _ in range(count)]

async def get_unsplash_images(query: str, count: int = 1) -> List[str]:
    """
    Scrapes high-quality image URLs from Unsplash using their search API.
    Returns a list of URLs.
    """
    # Sanitize query
    search_query = query.replace(" ", "+")
    # Increase per_page to allow for filtering of premium/plus images
    url = f"https://unsplash.com/napi/search/photos?query={search_query}&per_page=15"
    
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept": "*/*",
        "Referer": "https://unsplash.com/"
    }
    
    try:
        async with httpx.AsyncClient(follow_redirects=True, timeout=10.0) as client:
            response = await client.get(url, headers=headers)
            if response.status_code != 200:
                print(f"[SCRAPER] Unsplash NAPI returned status {response.status_code}")
                return []
            
            data = response.json()
            results = data.get("results", [])
            
            urls = []
            for res in results:
                # SKIP PREMIUM IMAGES (plus.unsplash.com) - they often 404 or redirect to login
                if "plus.unsplash.com" in res.get("urls", {}).get("regular", ""):
                    continue

                raw_url = res.get("urls", {}).get("regular")
                if raw_url:
                    # ROBUST FIX: Do NOT strip parameters using split('?'). 
                    if "?" in raw_url:
                        img_url = raw_url + "&auto=format&fit=crop&w=1280&q=80"
                    else:
                        img_url = raw_url + "?auto=format&fit=crop&w=1280&q=80"
                    urls.append(img_url)
                
                if len(urls) >= count:
                    break
            
            return urls
            
    except Exception as e:
        print(f"[SCRAPER ERROR] Failed to scrape Unsplash: {e}")
        return []

if __name__ == "__main__":
    # Test
    async def test():
        print("Testing Multi-Source Scraper...")
        imgs = await get_images("cyberpunk city street", count=2)
        print(f"Fulfilled {len(imgs)} urls:")
        for url in imgs:
            print(f" - {url}")
            
    asyncio.run(test())
