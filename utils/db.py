# from sqlmodel import SQLModel, create_engine, text
# from sqlalchemy.ext.asyncio import AsyncEngine, create_async_engine
# from typing import AsyncGenerator
# import os
# from dotenv import load_dotenv

# # ============================================================
# # NEW CODE / ST memory implementation: Import psycopg for checkpointing
# # ============================================================
# from psycopg import AsyncConnection
# from psycopg.rows import dict_row

# # Load .env relative to this file's location to ensure it works from any CWD
# base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# env_path = os.path.join(base_dir, ".env")
# if os.path.exists(env_path):
#     load_dotenv(env_path)
# else:
#     load_dotenv() # Fallback to CWD

# # Get DB URL from .env, handle the typical "postgresql://" vs "postgres://"
# DATABASE_URL = os.getenv("DATABASE_URL", "").strip()
# print("DATABASE_URL :", DATABASE_URL)

# # ============================================================
# # NEW CODE / ST memory implementation: Separate URLs for different drivers
# # ============================================================
# # asyncpg URL (for SQLModel)
# ASYNCPG_URL = DATABASE_URL
# if ASYNCPG_URL.startswith("postgres://"):
#     ASYNCPG_URL = ASYNCPG_URL.replace("postgres://", "postgresql+asyncpg://", 1)
# elif ASYNCPG_URL.startswith("postgresql://"):
#     ASYNCPG_URL = ASYNCPG_URL.replace("postgresql://", "postgresql+asyncpg://", 1)

# # psycopg URL (for checkpointing)
# PSYCOPG_URL = DATABASE_URL
# if PSYCOPG_URL.startswith("postgres://"):
#     PSYCOPG_URL = PSYCOPG_URL.replace("postgres://", "postgresql://", 1)
# # ============================================================

# # OLD CODE: Single URL for asyncpg only
# # if DATABASE_URL.startswith("postgres://"):
# #     DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql+asyncpg://", 1)
# # elif DATABASE_URL.startswith("postgresql://"):
# #     DATABASE_URL = DATABASE_URL.replace("postgresql://", "postgresql+asyncpg://", 1)

# # Create Async Engine
# # Note: "statement_cache_size": 0 is required for Supabase Transaction/Session poolers 
# # because they don't support prepared statements in this mode.
# _engine = None

# async def get_db_engine() -> AsyncEngine:
#     global _engine
#     if _engine is None:
#         _engine = create_async_engine(
#             ASYNCPG_URL,  # NEW CODE / ST memory implementation: Use asyncpg URL
#             echo=False,
#             future=True,
#             connect_args={"statement_cache_size": 0},
#             pool_pre_ping=True,
#             pool_recycle=300
#         )
#     return _engine

# async def init_db():
#     engine = await get_db_engine()
#     async with engine.begin() as conn:
#         # await conn.run_sync(SQLModel.metadata.drop_all) # WARNING: Dev only
#         await conn.run_sync(SQLModel.metadata.create_all)
        
#         # Create function to update updated_at timestamp
#         await conn.execute(text("""
#         CREATE OR REPLACE FUNCTION update_updated_at_column()
#         RETURNS TRIGGER AS $$
#         BEGIN
#             NEW.updated_at = now();
#             RETURN NEW;
#         END;
#         $$ language 'plpgsql';
#         """))
        
#         # Create trigger for project table if it doesn't exist
#         # We split commands because asyncpg/sqlalchemy doesn't support multiple statements in one execute call easily
#         await conn.execute(text("DROP TRIGGER IF EXISTS update_project_updated_at ON project;"))
        
#         await conn.execute(text("""
#         CREATE TRIGGER update_project_updated_at
#         BEFORE UPDATE ON project
#         FOR EACH ROW
#         EXECUTE PROCEDURE update_updated_at_column();
#         """))

# # ============================================================
# # NEW CODE / ST memory implementation: Checkpointer initialization
# # ============================================================
# async def init_checkpointer():
#     """
#     Initialize LangGraph checkpointer tables in Supabase.
#     Creates: checkpoints, checkpoint_writes, checkpoint_blobs tables.

#     This should be called ONCE during initial setup.
#     Alternative: Run SUPABASE_CHECKPOINT_TABLES.sql manually in Supabase SQL Editor.
#     """
#     from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver  # FIXED: Correct import path

#     print("[INFO] Initializing LangGraph checkpointer tables...")

#     try:
#         # Create connection with required parameters for Supabase
#         async with await AsyncConnection.connect(
#             PSYCOPG_URL,
#             autocommit=True,        # Required for .setup() to commit tables
#             row_factory=dict_row,   # Required for dict-style row access
#             prepare_threshold=0     # Required for Supabase pooler compatibility
#         ) as conn:
#             # Initialize checkpointer
#             checkpointer = AsyncPostgresSaver(conn)

#             # Create tables (idempotent - safe to run multiple times)
#             await checkpointer.setup()

#             print("[SUCCESS] ✅ Checkpointer tables created successfully!")
#             print("           - checkpoints")
#             print("           - checkpoint_writes")
#             print("           - checkpoint_blobs")

#     except Exception as e:
#         print(f"[ERROR] ❌ Failed to initialize checkpointer: {e}")
#         raise

# # ============================================================
# # NEW CODE / ST memory implementation: Get checkpointer instance
# # ============================================================
# _checkpointer = None
# _checkpointer_pool = None

# async def reset_checkpointer():
#     """Force-reset the cached checkpointer (call when connection goes stale)."""
#     global _checkpointer, _checkpointer_pool
#     if _checkpointer_pool:
#         try:
#             await _checkpointer_pool.close()
#         except Exception:
#             pass
#     _checkpointer = None
#     _checkpointer_pool = None

# async def get_checkpointer():
#     """
#     Get an AsyncPostgresSaver backed by a connection pool.
#     The pool handles reconnection automatically when Supabase drops
#     idle SSL connections during long-running agent pipelines.

#     Usage:
#         checkpointer = await get_checkpointer()
#         app = workflow.compile(checkpointer=checkpointer)
#     """
#     global _checkpointer, _checkpointer_pool
#     from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver

#     if _checkpointer is not None:
#         # Health check: verify the pool/connection is still alive
#         try:
#             if _checkpointer_pool:
#                 async with _checkpointer_pool.connection() as conn:
#                     await conn.execute("SELECT 1")
#             return _checkpointer
#         except Exception as e:
#             print(f"[DB] Checkpointer connection stale ({e}), recreating...")
#             await reset_checkpointer()

#     try:
#         from psycopg_pool import AsyncConnectionPool

#         # Build connection kwargs string for keepalive
#         # These prevent Supabase from dropping the SSL connection during idle periods
#         connect_kwargs = {
#             "autocommit": True,
#             "row_factory": dict_row,
#             "prepare_threshold": 0,
#         }

#         # Add TCP keepalive as URL query params
#         sep = "&" if "?" in PSYCOPG_URL else "?"
#         pool_url = (
#             PSYCOPG_URL
#             + sep
#             + "keepalives=1&keepalives_idle=30&keepalives_interval=10&keepalives_count=5"
#         )

#         _checkpointer_pool = AsyncConnectionPool(
#             conninfo=pool_url,
#             min_size=1,
#             max_size=3,
#             kwargs=connect_kwargs,
#             open=False,           # We'll open it explicitly
#         )
#         await _checkpointer_pool.open()

#         _checkpointer = AsyncPostgresSaver(_checkpointer_pool)
#         print("[DB] Checkpointer using AsyncConnectionPool (resilient to SSL drops)")
#         return _checkpointer

#     except ImportError:
#         # psycopg_pool not installed — fall back to single connection with keepalive
#         print("[DB] psycopg_pool not installed, using single connection with keepalive")

#         sep = "&" if "?" in PSYCOPG_URL else "?"
#         keepalive_url = (
#             PSYCOPG_URL
#             + sep
#             + "keepalives=1&keepalives_idle=30&keepalives_interval=10&keepalives_count=5"
#         )

#         conn = await AsyncConnection.connect(
#             keepalive_url,
#             autocommit=True,
#             row_factory=dict_row,
#             prepare_threshold=0,
#         )

#         _checkpointer = AsyncPostgresSaver(conn)
#         return _checkpointer




# ============================================================
# 🔥 WINDOWS ASYNC FIX — Safety net for psycopg
# ============================================================
import sys
import asyncio

if sys.platform == "win32":
    try:
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    except Exception:
        pass
# ============================================================

from sqlmodel import SQLModel, text
from sqlalchemy.ext.asyncio import AsyncEngine, create_async_engine
from typing import AsyncGenerator
import os
from dotenv import load_dotenv

# psycopg imports AFTER loop fix
from psycopg import AsyncConnection
from psycopg.rows import dict_row
import socket
from tenacity import retry, stop_after_attempt, wait_exponential, retry_if_exception_type

# ============================================================
# Load ENV
# ============================================================
base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
env_path = os.path.join(base_dir, ".env")

if os.path.exists(env_path):
    load_dotenv(env_path)
else:
    load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL", "").strip()
print("DATABASE_URL :", DATABASE_URL)

# ============================================================
# Build URLs
# ============================================================

# asyncpg URL (SQLModel)
ASYNCPG_URL = DATABASE_URL
if ASYNCPG_URL.startswith("postgres://"):
    ASYNCPG_URL = ASYNCPG_URL.replace("postgres://", "postgresql+asyncpg://", 1)
elif ASYNCPG_URL.startswith("postgresql://"):
    ASYNCPG_URL = ASYNCPG_URL.replace("postgresql://", "postgresql+asyncpg://", 1)

# psycopg URL (LangGraph checkpointer)
PSYCOPG_URL = DATABASE_URL
if PSYCOPG_URL.startswith("postgres://"):
    PSYCOPG_URL = PSYCOPG_URL.replace("postgres://", "postgresql://", 1)

# ============================================================
# SQLModel Async Engine
# ============================================================
_engine = None

async def get_db_engine() -> AsyncEngine:
    global _engine
    if _engine is None:
        _engine = create_async_engine(
            ASYNCPG_URL,
            echo=False,
            future=True,
            connect_args={"statement_cache_size": 0},
            pool_pre_ping=True,
            pool_recycle=300,
        )
    return _engine


# ============================================================
# INIT DB TABLES
# ============================================================
async def init_db():
    engine = await get_db_engine()
    async with engine.begin() as conn:
        await conn.run_sync(SQLModel.metadata.create_all)

        await conn.execute(text("""
        CREATE OR REPLACE FUNCTION update_updated_at_column()
        RETURNS TRIGGER AS $$
        BEGIN
            NEW.updated_at = now();
            RETURN NEW;
        END;
        $$ language 'plpgsql';
        """))

        await conn.execute(text(
            "DROP TRIGGER IF EXISTS update_project_updated_at ON project;"
        ))

        await conn.execute(text("""
        CREATE TRIGGER update_project_updated_at
        BEFORE UPDATE ON project
        FOR EACH ROW
        EXECUTE PROCEDURE update_updated_at_column();
        """))


# ============================================================
# CHECKPOINTER SETUP (LangGraph)
# ============================================================
async def init_checkpointer():
    """
    Create checkpoint tables in Supabase.
    Safe to run multiple times.
    """
    from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver

    print("[INFO] Initializing LangGraph checkpointer tables...")

    @retry(
        stop=stop_after_attempt(3),
        wait=wait_exponential(multiplier=1, min=2, max=10),
        retry=retry_if_exception_type((socket.gaierror, ConnectionRefusedError, TimeoutError)),
        reraise=True
    )
    async def _setup_with_retry():
        try:
            async with await AsyncConnection.connect(
                PSYCOPG_URL,
                autocommit=True,
                row_factory=dict_row,
                prepare_threshold=None,
            ) as conn:
                checkpointer = AsyncPostgresSaver(conn)
                await checkpointer.setup()
                print("[SUCCESS] Checkpointer tables initialized via setup()")
        except socket.gaierror:
            print("[DB ERROR] 🌐 DNS Resolution Failed. Check your internet connection or Supabase host.")
            raise

    try:
        await _setup_with_retry()

    except Exception as e:
        error_str = str(e).lower()
        # Try manual table creation if setup fails
        if "prepared statement" in error_str or "already exists" in error_str:
            print("[INFO] Creating tables manually via raw SQL...")
            try:
                # Use a completely fresh connection for table creation
                async with await AsyncConnection.connect(
                    PSYCOPG_URL,
                    autocommit=True,
                    row_factory=dict_row,
                    prepare_threshold=None,
                ) as conn:
                    # Create tables via SQL
                    statements = [
                        """CREATE TABLE IF NOT EXISTS checkpoints (
                            thread_id TEXT NOT NULL,
                            checkpoint_ns TEXT NOT NULL DEFAULT '',
                            checkpoint_id TEXT NOT NULL,
                            parent_checkpoint_id TEXT,
                            type TEXT,
                            checkpoint JSONB NOT NULL,
                            metadata JSONB NOT NULL DEFAULT '{}',
                            PRIMARY KEY (thread_id, checkpoint_ns, checkpoint_id)
                        )""",
                        
                        """CREATE INDEX IF NOT EXISTS idx_checkpoints_thread_id
                            ON checkpoints(thread_id)""",
                        
                        """CREATE INDEX IF NOT EXISTS idx_checkpoints_parent
                            ON checkpoints(parent_checkpoint_id)""",
                        
                        """CREATE TABLE IF NOT EXISTS checkpoint_writes (
                            thread_id TEXT NOT NULL,
                            checkpoint_ns TEXT NOT NULL DEFAULT '',
                            checkpoint_id TEXT NOT NULL,
                            task_id TEXT NOT NULL,
                            idx INTEGER NOT NULL,
                            channel TEXT NOT NULL,
                            type TEXT,
                            value JSONB,
                            PRIMARY KEY (thread_id, checkpoint_ns, checkpoint_id, task_id, idx)
                        )""",
                        
                        """CREATE INDEX IF NOT EXISTS idx_checkpoint_writes_thread_id
                            ON checkpoint_writes(thread_id)""",
                        
                        """CREATE TABLE IF NOT EXISTS checkpoint_blobs (
                            thread_id TEXT NOT NULL,
                            checkpoint_ns TEXT NOT NULL DEFAULT '',
                            channel TEXT NOT NULL,
                            version TEXT NOT NULL,
                            type TEXT NOT NULL,
                            blob BYTEA,
                            PRIMARY KEY (thread_id, checkpoint_ns, channel, version)
                        )""",
                        
                        """CREATE INDEX IF NOT EXISTS idx_checkpoint_blobs_thread_id
                            ON checkpoint_blobs(thread_id)"""
                    ]
                    
                    for statement in statements:
                        try:
                            await conn.execute(statement)
                        except Exception as stmt_err:
                            # Table might already exist, that's ok
                            if "already exists" not in str(stmt_err):
                                raise
                    
                    print("[SUCCESS] Checkpointer tables created/verified via SQL")
                    
            except Exception as e2:
                print(f"[ERROR] Failed to create tables: {e2}")
                raise
        else:
            print(f"[ERROR] Failed to initialize checkpointer: {e}")
            raise


# ============================================================
# CHECKPOINTER POOL
# ============================================================
_checkpointer = None
_checkpointer_pool = None

async def reset_checkpointer():
    global _checkpointer, _checkpointer_pool

    if _checkpointer_pool:
        try:
            await _checkpointer_pool.close()
        except Exception:
            pass

    _checkpointer = None
    _checkpointer_pool = None


async def get_checkpointer():
    """
    Returns AsyncPostgresSaver backed by connection pool.
    Handles Supabase SSL drops automatically.
    """
    global _checkpointer, _checkpointer_pool
    from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver

    if _checkpointer is not None:
        try:
            if _checkpointer_pool:
                async with _checkpointer_pool.connection() as conn:
                    await conn.execute("SELECT 1")
            return _checkpointer
        except Exception as e:
            error_str = str(e).lower()
            # Prepared statement cache issues require full reset
            if "prepared statement" in error_str:
                print(f"[DB] Prepared statement cache issue, force reset and reconnect...")
                await reset_checkpointer()
            else:
                print(f"[DB] Checkpointer connection stale ({e}), recreating...")
                await reset_checkpointer()

    try:
        from psycopg_pool import AsyncConnectionPool

        sep = "&" if "?" in PSYCOPG_URL else "?"
        pool_url = (
            PSYCOPG_URL
            + sep
            + "keepalives=1&keepalives_idle=30&keepalives_interval=10&keepalives_count=5"
        )

        _checkpointer_pool = AsyncConnectionPool(
            conninfo=pool_url,
            min_size=1,
            max_size=3,
            kwargs={
                "autocommit": True,
                "row_factory": dict_row,
                "prepare_threshold": None,  # Completely disable prepared statements
            },
            open=False,
        )

        @retry(
            stop=stop_after_attempt(5),
            wait=wait_exponential(multiplier=1, min=1, max=15),
            retry=retry_if_exception_type((socket.gaierror, ConnectionRefusedError, TimeoutError)),
            before_sleep=lambda retry_state: print(f"[DB] Connection failed (Attempt {retry_state.attempt_number}). Retrying in {retry_state.next_action.sleep}s..."),
            reraise=True
        )
        async def _open_pool():
            try:
                await _checkpointer_pool.open()
            except socket.gaierror:
                print("[DB ERROR] 🌐 DNS Lookup failed for Supabase. Retrying pool open...")
                raise

        await _open_pool()

        _checkpointer = AsyncPostgresSaver(_checkpointer_pool)
        print("[DB] Checkpointer using AsyncConnectionPool (prepare_threshold=None)")
        return _checkpointer

    except ImportError:
        print("[DB] psycopg_pool not installed — using single connection")

        sep = "&" if "?" in PSYCOPG_URL else "?"
        keepalive_url = (
            PSYCOPG_URL
            + sep
            + "keepalives=1&keepalives_idle=30&keepalives_interval=10&keepalives_count=5"
        )

        conn = await AsyncConnection.connect(
            keepalive_url,
            autocommit=True,
            row_factory=dict_row,
            prepare_threshold=0,
        )

        _checkpointer = AsyncPostgresSaver(conn)
        return _checkpointer