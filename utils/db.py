from sqlmodel import SQLModel, create_engine, text
from sqlalchemy.ext.asyncio import AsyncEngine, create_async_engine
from typing import AsyncGenerator
import os
from dotenv import load_dotenv

# ============================================================
# NEW CODE / ST memory implementation: Import psycopg for checkpointing
# ============================================================
from psycopg import AsyncConnection
from psycopg.rows import dict_row

# Load .env relative to this file's location to ensure it works from any CWD
base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
env_path = os.path.join(base_dir, ".env")
if os.path.exists(env_path):
    load_dotenv(env_path)
else:
    load_dotenv() # Fallback to CWD

# Get DB URL from .env, handle the typical "postgresql://" vs "postgres://"
DATABASE_URL = os.getenv("DATABASE_URL", "").strip()

# ============================================================
# NEW CODE / ST memory implementation: Separate URLs for different drivers
# ============================================================
# asyncpg URL (for SQLModel)
ASYNCPG_URL = DATABASE_URL
if ASYNCPG_URL.startswith("postgres://"):
    ASYNCPG_URL = ASYNCPG_URL.replace("postgres://", "postgresql+asyncpg://", 1)
elif ASYNCPG_URL.startswith("postgresql://"):
    ASYNCPG_URL = ASYNCPG_URL.replace("postgresql://", "postgresql+asyncpg://", 1)

# psycopg URL (for checkpointing)
PSYCOPG_URL = DATABASE_URL
if PSYCOPG_URL.startswith("postgres://"):
    PSYCOPG_URL = PSYCOPG_URL.replace("postgres://", "postgresql://", 1)
# ============================================================

# OLD CODE: Single URL for asyncpg only
# if DATABASE_URL.startswith("postgres://"):
#     DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql+asyncpg://", 1)
# elif DATABASE_URL.startswith("postgresql://"):
#     DATABASE_URL = DATABASE_URL.replace("postgresql://", "postgresql+asyncpg://", 1)

# Create Async Engine
# Note: "statement_cache_size": 0 is required for Supabase Transaction/Session poolers 
# because they don't support prepared statements in this mode.
_engine = None

async def get_db_engine() -> AsyncEngine:
    global _engine
    if _engine is None:
        _engine = create_async_engine(
            ASYNCPG_URL,  # NEW CODE / ST memory implementation: Use asyncpg URL
            echo=False,
            future=True,
            connect_args={"statement_cache_size": 0},
            pool_pre_ping=True,
            pool_recycle=300
        )
    return _engine

async def init_db():
    engine = await get_db_engine()
    async with engine.begin() as conn:
        # await conn.run_sync(SQLModel.metadata.drop_all) # WARNING: Dev only
        await conn.run_sync(SQLModel.metadata.create_all)
        
        # Create function to update updated_at timestamp
        await conn.execute(text("""
        CREATE OR REPLACE FUNCTION update_updated_at_column()
        RETURNS TRIGGER AS $$
        BEGIN
            NEW.updated_at = now();
            RETURN NEW;
        END;
        $$ language 'plpgsql';
        """))
        
        # Create trigger for project table if it doesn't exist
        # We split commands because asyncpg/sqlalchemy doesn't support multiple statements in one execute call easily
        await conn.execute(text("DROP TRIGGER IF EXISTS update_project_updated_at ON project;"))
        
        await conn.execute(text("""
        CREATE TRIGGER update_project_updated_at
        BEFORE UPDATE ON project
        FOR EACH ROW
        EXECUTE PROCEDURE update_updated_at_column();
        """))

# ============================================================
# NEW CODE / ST memory implementation: Checkpointer initialization
# ============================================================
async def init_checkpointer():
    """
    Initialize LangGraph checkpointer tables in Supabase.
    Creates: checkpoints, checkpoint_writes, checkpoint_blobs tables.

    This should be called ONCE during initial setup.
    Alternative: Run SUPABASE_CHECKPOINT_TABLES.sql manually in Supabase SQL Editor.
    """
    from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver  # FIXED: Correct import path

    print("[INFO] Initializing LangGraph checkpointer tables...")

    try:
        # Create connection with required parameters for Supabase
        async with await AsyncConnection.connect(
            PSYCOPG_URL,
            autocommit=True,        # Required for .setup() to commit tables
            row_factory=dict_row,   # Required for dict-style row access
            prepare_threshold=0     # Required for Supabase pooler compatibility
        ) as conn:
            # Initialize checkpointer
            checkpointer = AsyncPostgresSaver(conn)

            # Create tables (idempotent - safe to run multiple times)
            await checkpointer.setup()

            print("[SUCCESS] ✅ Checkpointer tables created successfully!")
            print("           - checkpoints")
            print("           - checkpoint_writes")
            print("           - checkpoint_blobs")

    except Exception as e:
        print(f"[ERROR] ❌ Failed to initialize checkpointer: {e}")
        raise

# ============================================================
# NEW CODE / ST memory implementation: Get checkpointer instance
# ============================================================
_checkpointer = None
_checkpointer_pool = None

async def reset_checkpointer():
    """Force-reset the cached checkpointer (call when connection goes stale)."""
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
    Get an AsyncPostgresSaver backed by a connection pool.
    The pool handles reconnection automatically when Supabase drops
    idle SSL connections during long-running agent pipelines.

    Usage:
        checkpointer = await get_checkpointer()
        app = workflow.compile(checkpointer=checkpointer)
    """
    global _checkpointer, _checkpointer_pool
    from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver

    if _checkpointer is not None:
        # Health check: verify the pool/connection is still alive
        try:
            if _checkpointer_pool:
                async with _checkpointer_pool.connection() as conn:
                    await conn.execute("SELECT 1")
            return _checkpointer
        except Exception as e:
            print(f"[DB] Checkpointer connection stale ({e}), recreating...")
            await reset_checkpointer()

    try:
        from psycopg_pool import AsyncConnectionPool

        # Build connection kwargs string for keepalive
        # These prevent Supabase from dropping the SSL connection during idle periods
        connect_kwargs = {
            "autocommit": True,
            "row_factory": dict_row,
            "prepare_threshold": 0,
        }

        # Add TCP keepalive as URL query params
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
            kwargs=connect_kwargs,
            open=False,           # We'll open it explicitly
        )
        await _checkpointer_pool.open()

        _checkpointer = AsyncPostgresSaver(_checkpointer_pool)
        print("[DB] Checkpointer using AsyncConnectionPool (resilient to SSL drops)")
        return _checkpointer

    except ImportError:
        # psycopg_pool not installed — fall back to single connection with keepalive
        print("[DB] psycopg_pool not installed, using single connection with keepalive")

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
