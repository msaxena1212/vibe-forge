import sys
import asyncio

# ################################################################
# ################################################################
# ##                                                            ##
# ##   OLD WINDOWS ASYNC FIX (COMMENTED OUT)                    ##
# ##   Problem: set_event_loop_policy() alone does NOT fix      ##
# ##   the ProactorEventLoop issue when uvicorn has already     ##
# ##   started with ProactorEventLoop before this module loads. ##
# ##                                                            ##
# ################################################################
# ################################################################
# if sys.platform == "win32":
#     try:
#         asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
#     except Exception:
#         pass
# ################################################################
# ##               END OLD WINDOWS FIX                          ##
# ################################################################


# ################################################################
# ################################################################
# ##                                                            ##
# ##   NEW WINDOWS ASYNC FIX (ACTIVE)                           ##
# ##                                                            ##
# ##   1. Set policy for future loops                           ##
# ##   2. Detect if ProactorEventLoop is current loop and       ##
# ##      replace it with SelectorEventLoop                     ##
# ##   3. Warn loudly if a RUNNING ProactorEventLoop is found   ##
# ##      (cannot be replaced — user must restart with           ##
# ##      --loop asyncio flag)                                  ##
# ##                                                            ##
# ################################################################
# ################################################################
if sys.platform == "win32":
    import selectors

    # Set policy for any future event loops
    asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())

    # Try to detect and replace a ProactorEventLoop that's set but not yet running
    try:
        _loop = asyncio.get_event_loop()
        if isinstance(_loop, asyncio.ProactorEventLoop):
            _sel = selectors.SelectSelector()
            _new = asyncio.SelectorEventLoop(_sel)
            asyncio.set_event_loop(_new)
            print("[DB WINDOWS FIX] Replaced ProactorEventLoop with SelectorEventLoop")
    except RuntimeError:
        pass  # No event loop set yet — policy will handle it

    # Check if a loop is already RUNNING (cannot replace — must use --loop asyncio)
    try:
        _running = asyncio.get_running_loop()
        if isinstance(_running, asyncio.ProactorEventLoop):
            print("=" * 70)
            print("[FATAL] ProactorEventLoop is RUNNING. psycopg WILL crash.")
            print("[FATAL] FIX: Run with --loop asyncio flag:")
            print("[FATAL]   uvicorn apps.api.main:app --loop asyncio")
            print("=" * 70)
    except RuntimeError:
        pass  # No running loop — good, our policy will work
# ################################################################
# ##               END NEW WINDOWS FIX                          ##
# ################################################################


from sqlmodel import SQLModel, text
from sqlalchemy.ext.asyncio import AsyncEngine, create_async_engine
from sqlalchemy.pool import NullPool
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

# ============================================================
# Connection URLs
# ============================================================
# DATABASE_URL = Transaction Pooler (port 6543) — runtime queries
# DATABASE_DIRECT_URL = Direct Connection (port 5432) — migrations/DDL
DATABASE_URL = os.getenv("DATABASE_URL", "").strip()
DATABASE_DIRECT_URL = os.getenv("DATABASE_DIRECT_URL", "").strip()

# Fallback: if no direct URL provided, use DATABASE_URL for everything
if not DATABASE_DIRECT_URL:
    DATABASE_DIRECT_URL = DATABASE_URL

print(f"[DB] Pooler URL (runtime):  ...{DATABASE_URL[-40:]}" if DATABASE_URL else "[DB] No DATABASE_URL set")
print(f"[DB] Direct URL (migrations): ...{DATABASE_DIRECT_URL[-40:]}" if DATABASE_DIRECT_URL else "[DB] No DATABASE_DIRECT_URL set")

# ============================================================
# Build driver-specific URLs
# ============================================================

def _to_asyncpg_url(url: str) -> str:
    """Convert a postgres URL to asyncpg format for SQLAlchemy."""
    if url.startswith("postgres://"):
        return url.replace("postgres://", "postgresql+asyncpg://", 1)
    elif url.startswith("postgresql://"):
        return url.replace("postgresql://", "postgresql+asyncpg://", 1)
    return url


def _to_psycopg_url(url: str) -> str:
    """Convert a postgres URL to psycopg format."""
    if url.startswith("postgres://"):
        return url.replace("postgres://", "postgresql://", 1)
    return url


# Runtime URLs (Transaction Pooler — port 6543)
ASYNCPG_URL = _to_asyncpg_url(DATABASE_URL)
PSYCOPG_URL = _to_psycopg_url(DATABASE_URL)

# Migration URLs (Direct Connection — port 5432)
ASYNCPG_DIRECT_URL = _to_asyncpg_url(DATABASE_DIRECT_URL)
PSYCOPG_DIRECT_URL = _to_psycopg_url(DATABASE_DIRECT_URL)


# ============================================================
# SQLModel Async Engine (Transaction Pooler)
#
# Uses NullPool because Supavisor (external pooler) manages
# connection pooling. Double-pooling causes stale connections.
# Prepared statements disabled (not supported in transaction mode).
# ============================================================
_engine = None


async def get_db_engine() -> AsyncEngine:
    """
    Returns the runtime async engine backed by the transaction pooler.
    Uses NullPool — Supavisor handles connection pooling externally.
    """
    global _engine
    if _engine is None:
        _engine = create_async_engine(
            ASYNCPG_URL,
            echo=False,
            future=True,
            poolclass=NullPool,  # Let Supavisor handle pooling
            connect_args={
                "statement_cache_size": 0,            # Disable asyncpg prepared stmt cache
                "prepared_statement_cache_size": 0,   # Disable prepared statement cache
            },
        )
    return _engine


# ============================================================
# INIT DB TABLES (Direct Connection — DDL needs direct access)
# ============================================================
async def init_db():
    """
    Initialize application tables (Project, ChatMessage, etc.).
    Uses DIRECT connection (port 5432) because DDL/migrations
    don't work reliably through the transaction pooler.
    """
    # Create a temporary engine with direct connection for migrations
    migration_engine = create_async_engine(
        ASYNCPG_DIRECT_URL,
        echo=False,
        future=True,
        connect_args={"statement_cache_size": 0},
        pool_pre_ping=True,
        pool_recycle=300,
    )

    try:
        async with migration_engine.begin() as conn:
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

        print("[DB] Tables initialized via direct connection")
    finally:
        await migration_engine.dispose()


# ============================================================
# CHECKPOINTER SETUP (Direct Connection for DDL)
# ============================================================
async def init_checkpointer():
    """
    Create checkpoint tables in Supabase.
    Uses DIRECT connection because CREATE TABLE is DDL.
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
            # Use DIRECT connection for DDL operations
            async with await AsyncConnection.connect(
                PSYCOPG_DIRECT_URL,
                autocommit=True,
                row_factory=dict_row,
                prepare_threshold=None,
            ) as conn:
                checkpointer = AsyncPostgresSaver(conn)
                await checkpointer.setup()
                print("[SUCCESS] Checkpointer tables initialized via direct connection")
        except socket.gaierror:
            print("[DB ERROR] DNS Resolution Failed. Check your internet connection or Supabase host.")
            raise

    try:
        await _setup_with_retry()

    except Exception as e:
        error_str = str(e).lower()
        if "prepared statement" in error_str or "already exists" in error_str:
            print("[INFO] Creating tables manually via raw SQL (direct connection)...")
            try:
                async with await AsyncConnection.connect(
                    PSYCOPG_DIRECT_URL,
                    autocommit=True,
                    row_factory=dict_row,
                    prepare_threshold=None,
                ) as conn:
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
                            if "already exists" not in str(stmt_err):
                                raise

                    print("[SUCCESS] Checkpointer tables created/verified via SQL (direct)")

            except Exception as e2:
                print(f"[ERROR] Failed to create tables: {e2}")
                raise
        else:
            print(f"[ERROR] Failed to initialize checkpointer: {e}")
            raise


# ============================================================
# CHECKPOINTER POOL (Transaction Pooler for runtime)
#
# Uses psycopg_pool on top of Supavisor's transaction pooler.
# The psycopg pool provides resilience (auto-reconnection on
# SSL drops) while Supavisor handles DB-level connection sharing.
# Pool kept small (1-3) since Supavisor does the heavy lifting.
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
    Returns AsyncPostgresSaver backed by connection pool.
    Uses the TRANSACTION POOLER (port 6543) for runtime queries.
    Handles Supabase SSL drops automatically via psycopg_pool.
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
                "prepare_threshold": None,  # Disabled — transaction pooler doesn't support prepared stmts
            },
            open=False,
        )

        @retry(
            stop=stop_after_attempt(5),
            wait=wait_exponential(multiplier=1, min=1, max=15),
            retry=retry_if_exception_type((socket.gaierror, ConnectionRefusedError, TimeoutError)),
            before_sleep=lambda retry_state: print(
                f"[DB] Connection failed (Attempt {retry_state.attempt_number}). Retrying in {retry_state.next_action.sleep}s..."
            ),
            reraise=True
        )
        async def _open_pool():
            try:
                await _checkpointer_pool.open()
            except socket.gaierror:
                print("[DB ERROR] DNS Lookup failed for Supabase pooler. Retrying...")
                raise

        await _open_pool()

        _checkpointer = AsyncPostgresSaver(_checkpointer_pool)
        print("[DB] Checkpointer connected via transaction pooler (prepare_threshold=None)")
        return _checkpointer

    except ImportError:
        print("[DB] psycopg_pool not installed — using single connection to pooler")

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
            prepare_threshold=None,
        )

        _checkpointer = AsyncPostgresSaver(conn)
        return _checkpointer
