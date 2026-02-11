import sys
import asyncio
import os
from dotenv import load_dotenv
import socket

# 1. Enforce Loop Policy
if sys.platform == 'win32':
    from asyncio import WindowsSelectorEventLoopPolicy
    asyncio.set_event_loop_policy(WindowsSelectorEventLoopPolicy())
    print("✅ Policy set: WindowsSelectorEventLoopPolicy")

# 2. Load Env
load_dotenv()
# DATABASE_URL = os.getenv("DATABASE_URL")
# Use the alternative pooler URL which resolved successfully
db_url = "postgresql://postgres.uidxamxmzavtgpqkyqrm:WMHrulTNZz4A2RLP@aws-1-ap-south-1.pooler.supabase.com:6543/postgres"

if not db_url:
    print("❌ Error: DATABASE_URL not found in .env")
    sys.exit(1)

async def test_conn():
    print(f"Testing connection for: {db_url.split('@')[-1]}")
    
    # DNS Test
    import urllib.parse
    parsed = urllib.parse.urlparse(db_url)
    host = parsed.hostname
    port = parsed.port or 5432
    
    print(f"Resolving {host}...")
    try:
        ip = socket.gethostbyname(host)
        print(f"✅ DNS Resolved: {ip}")
    except Exception as e:
        print(f"❌ DNS Failed: {e}")
        return

    # Socket Test
    print(f"Opening socket to {host}:{port}...")
    try:
        socket.create_connection((host, port), timeout=5)
        print("✅ Socket connection successful.")
    except Exception as e:
        print(f"❌ Socket Failed: {e}")
        return

    # Psycopg Test
    print("Testing Psycopg connection...")
    try:
        import psycopg
        async with await psycopg.AsyncConnection.connect(db_url, prepare_threshold=0) as conn:
            async with conn.cursor() as cur:
                await cur.execute("SELECT 1")
                res = await cur.fetchone()
                print(f"✅ Psycopg Query successful: {res}")
    except Exception as e:
        print(f"❌ Psycopg Failed: {e}")

if __name__ == "__main__":
    asyncio.run(test_conn())
