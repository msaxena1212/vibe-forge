import asyncio
import os
import sys
from psycopg import AsyncConnection
from dotenv import load_dotenv

# Add cwd to path for utils
sys.path.append(os.getcwd())
from utils.db import PSYCOPG_DIRECT_URL as PSYCOPG_URL  # Use direct connection for DDL

async def migrate():
    print(f"Connecting to database...")
    try:
        async with await AsyncConnection.connect(PSYCOPG_URL, autocommit=True) as conn:
            async with conn.cursor() as cur:
                print("Checking for 'task_path' column in 'checkpoint_writes'...")
                
                # Check if column exists
                await cur.execute("""
                    SELECT column_name 
                    FROM information_schema.columns 
                    WHERE table_name='checkpoint_writes' AND column_name='task_path';
                """)
                column_exists = await cur.fetchone()
                
                if not column_exists:
                    print("Adding 'task_path' column and updating Primary Key...")
                    await cur.execute("""
                        -- 1. Drop old primary key
                        ALTER TABLE checkpoint_writes DROP CONSTRAINT IF EXISTS checkpoint_writes_pkey;
                        
                        -- 2. Add column with default value
                        ALTER TABLE checkpoint_writes ADD COLUMN IF NOT EXISTS task_path TEXT NOT NULL DEFAULT '';
                        
                        -- 3. Add new primary key including task_path
                        ALTER TABLE checkpoint_writes ADD PRIMARY KEY (thread_id, checkpoint_ns, checkpoint_id, task_id, task_path, idx);
                    """)
                    print("✅ Migration completed successfully!")
                else:
                    print("✅ Column 'task_path' already exists. No action needed.")

    except Exception as e:
        print(f"❌ Migration failed: {e}")
        import traceback
        traceback.print_exc()

if __name__ == "__main__":
    # Ensure selector policy on Windows
    if sys.platform == 'win32':
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    
    asyncio.run(migrate())
