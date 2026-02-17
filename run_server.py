import sys
import asyncio
import selectors
import os
from dotenv import load_dotenv

load_dotenv()
if __name__ == "__main__":
    if sys.platform == "win32":
        # Use asyncio.run with explicit SelectorEventLoop factory
        def selector_loop_factory():
            return asyncio.SelectorEventLoop(selectors.SelectSelector())
        
        # Import AFTER loop setup to avoid early event loop creation
        import uvicorn
        
        # Run uvicorn with SelectorEventLoop
        asyncio.run(
            uvicorn.Server(
                uvicorn.Config(
                    "apps.api.main:app",
                    host="127.0.0.1",
                    port=8002,
                    reload=False,
                    loop="asyncio",
                )
            ).serve(),
            loop_factory=selector_loop_factory
        )
    else:
        import uvicorn
        uvicorn.run(
            "apps.api.main:app",
            host=os.getenv("HOST", "localhost"),
            port=int(os.getenv("PORT", 8002)),
            reload=False,
        )