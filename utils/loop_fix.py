import sys
import asyncio
import selectors

def get_selector_loop_factory():
    """
    Returns a factory that creates a SelectorEventLoop, even on Windows.
    Required for Psycopg (binary/async) to function correctly.
    """
    def factory():
        if sys.platform == 'win32':
            return asyncio.SelectorEventLoop(selectors.SelectSelector())
        return asyncio.new_event_loop()
    return factory

def enforce_selector_policy():
    """
    Enforces the SelectorEventLoopPolicy globally.
    """
    if sys.platform == 'win32':
        try:
            from asyncio import WindowsSelectorEventLoopPolicy
            if not isinstance(asyncio.get_event_loop_policy(), WindowsSelectorEventLoopPolicy):
                asyncio.set_event_loop_policy(WindowsSelectorEventLoopPolicy())
                print("[LOOP-FIX] Enforced WindowsSelectorEventLoopPolicy.")
        except Exception as e:
            print(f"[LOOP-FIX] WARNING: Failed to set loop policy: {e}")

def check_loop_type():
    """
    Checks the currently running loop type and prints it.
    """
    try:
        loop = asyncio.get_running_loop()
        print(f"[LOOP-FIX] Currently running loop: {type(loop)}")
        return loop
    except RuntimeError:
        print("[LOOP-FIX] No loop currently running.")
        return None
