import httpx
import asyncio
import random
from typing import List, Optional

async def get_unsplash_images(query: str, count: int = 1) -> List[str]:
    """
    Scrapes high-quality image URLs from Unsplash using their search API.
    Returns a list of URLs.
    """
    # Sanitize query
    search_query = query.replace(" ", "+")
    url = f"https://unsplash.com/napi/search/photos?query={search_query}&per_page={count + 5}"
    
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
                raw_url = res.get("urls", {}).get("regular")
                if raw_url:
                    # Clean and optimize for web preview
                    clean_url = raw_url.split('?')[0] + "?auto=format&fit=crop&w=1280&q=80"
                    urls.append(clean_url)
                
                if len(urls) >= count:
                    break
            
            return urls
            
    except Exception as e:
        print(f"[SCRAPER ERROR] Failed to scrape Unsplash: {e}")
        return []

if __name__ == "__main__":
    # Test
    async def test():
        imgs = await get_unsplash_images("modern bakery", count=3)
        print(f"Found {len(imgs)} images:")
        for img in imgs:
            print(img)
            
    asyncio.run(test())
