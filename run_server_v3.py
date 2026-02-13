import sys
import asyncio
import os
import uvicorn
from utils.loop_fix import get_selector_loop_factory, enforce_selector_policy

enforce_selector_policy()

sys.path.append(os.getcwd())

def start_server():
    """
    Starts the FastAPI server with production settings.
    """
    print("Vibe LangGraph Production Server starting...")
 
    try:
        from apps.api.main import app
    except ImportError as e:
        print(f"Critical Error: Could not import app. {e}")
        sys.exit(1)

    port = int(os.getenv("PORT", 8000))
    host = os.getenv("HOST", "0.0.0.0")
    
    print(f"Serving on http://{host}:{port}")
    
    config = uvicorn.Config(
        app, 
        host=host, 
        port=port, 
        log_level="info", 
        loop="asyncio",
        reload=False
    )
    server = uvicorn.Server(config)
    
    # Use the Golden Fix for Psycopg (loop_factory) on Windows/Python 3.11+
    # On Linux or older Python, standard asyncio.run is sufficient
    try:
        if sys.platform == 'win32' and sys.version_info >= (3, 11):
            asyncio.run(server.serve(), loop_factory=get_selector_loop_factory())
        else:
            asyncio.run(server.serve())
    except KeyboardInterrupt:
        print("\nServer stopped by user.")
    except Exception as e:
        print(f"Server failure: {e}")
        import traceback
        traceback.print_exc()

if __name__ == "__main__":
    start_server()
