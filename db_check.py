import asyncio
import os
import sys
from psycopg import AsyncConnection
from dotenv import load_dotenv

# Add cwd to path for utils
sys.path.append(os.getcwd())
from utils.db import PSYCOPG_URL

async def check():
    print(f"Connecting to database...")
    try:
        output = []
        async with await AsyncConnection.connect(PSYCOPG_URL, autocommit=True) as conn:
            async with conn.cursor() as cur:
                # Check checkpoint_writes
                output.append("\n--- checkpoint_writes columns ---")
                await cur.execute("""
                    SELECT column_name, data_type, is_nullable
                    FROM information_schema.columns 
                    WHERE table_name='checkpoint_writes';
                """)
                columns = await cur.fetchall()
                for col in columns:
                    output.append(f"Column: {col[0]}, Type: {col[1]}, Nullable: {col[2]}")
                
                output.append("\n--- checkpoint_writes constraints ---")
                await cur.execute("""
                    SELECT conname, pg_get_constraintdef(c.oid)
                    FROM pg_constraint c
                    JOIN pg_namespace n ON n.oid = c.connamespace
                    WHERE contype IN ('p','u') AND conrelid = 'checkpoint_writes'::regclass;
                """)
                constraints = await cur.fetchall()
                for con in constraints:
                    output.append(f"Constraint: {con[0]}, Def: {con[1]}")

                # Check checkpoints
                output.append("\n--- checkpoints schema ---")
                await cur.execute("""
                    SELECT column_name, data_type, is_nullable
                    FROM information_schema.columns 
                    WHERE table_name='checkpoints';
                """)
                columns = await cur.fetchall()
                for col in columns:
                    output.append(str(col))

                output.append("\n--- Table Counts ---")
                for table in ['checkpoints', 'checkpoint_writes', 'checkpoint_blobs', 'project']:
                    await cur.execute(f"SELECT COUNT(*) FROM {table}")
                    count = await cur.fetchone()
                    output.append(f"{table}: {count[0]}")

        with open("db_check_out.txt", "w", encoding="utf-8") as f:
            f.write("\n".join(output))
        print("✅ Results written to db_check_out.txt")

    except Exception as e:
        print(f"❌ Check failed: {e}")

if __name__ == "__main__":
    if sys.platform == 'win32':
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    asyncio.run(check())
