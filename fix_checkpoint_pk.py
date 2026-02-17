import asyncio
import os
import sys
from psycopg import AsyncConnection
from dotenv import load_dotenv

# Add cwd to path for utils
sys.path.append(os.getcwd())
from utils.db import PSYCOPG_DIRECT_URL as PSYCOPG_URL  # Use direct connection for DDL

async def fix_pk():
    print(f"Connecting to database...")
    try:
        async with await AsyncConnection.connect(PSYCOPG_URL, autocommit=True) as conn:
            async with conn.cursor() as cur:
                print("Dropping current primary key...")
                await cur.execute("ALTER TABLE checkpoint_writes DROP CONSTRAINT IF EXISTS checkpoint_writes_pkey;")
                
                print("Setting primary key to match library expectations (WITHOUT task_path)...")
                # The library's SQL uses: ON CONFLICT (thread_id, checkpoint_ns, checkpoint_id, task_id, idx)
                # So the PK must exactly match these columns.
                await cur.execute("""
                    ALTER TABLE checkpoint_writes 
                    ADD PRIMARY KEY (thread_id, checkpoint_ns, checkpoint_id, task_id, idx);
                """)
                print("✅ Primary key successfully updated!")

    except Exception as e:
        print(f"❌ Fix failed: {e}")
        print("Note: If this fails with 'could not create unique index', you may have duplicate writes.")
        print("You can try: DELETE FROM checkpoint_writes WHERE ctid NOT IN (SELECT min(ctid) FROM checkpoint_writes GROUP BY thread_id, checkpoint_ns, checkpoint_id, task_id, idx);")

if __name__ == "__main__":
    if sys.platform == 'win32':
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    asyncio.run(fix_pk())
