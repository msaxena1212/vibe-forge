-- ============================================================
-- LANGGRAPH CHECKPOINT TABLES FOR SUPABASE
-- ============================================================
-- Run this script in Supabase SQL Editor to create checkpoint tables
-- These tables are used by AsyncPostgresSaver for state persistence
--
-- Created: 2026-02-07
-- Purpose: Enable LangGraph automatic checkpointing with PostgreSQL
-- ============================================================

-- 1. CHECKPOINTS TABLE
-- Stores state snapshots after each node execution
CREATE TABLE IF NOT EXISTS checkpoints (
    thread_id TEXT NOT NULL,
    checkpoint_ns TEXT NOT NULL DEFAULT '',
    checkpoint_id TEXT NOT NULL,
    parent_checkpoint_id TEXT,
    type TEXT,
    checkpoint JSONB NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}',
    PRIMARY KEY (thread_id, checkpoint_ns, checkpoint_id)
);

-- Index for fast thread_id lookups
CREATE INDEX IF NOT EXISTS idx_checkpoints_thread_id
    ON checkpoints(thread_id);

-- Index for parent-child checkpoint navigation
CREATE INDEX IF NOT EXISTS idx_checkpoints_parent
    ON checkpoints(parent_checkpoint_id);

-- ============================================================

-- 2. CHECKPOINT_WRITES TABLE
-- Stores pending state updates before they're committed to checkpoints
CREATE TABLE IF NOT EXISTS checkpoint_writes (
    thread_id TEXT NOT NULL,
    checkpoint_ns TEXT NOT NULL DEFAULT '',
    checkpoint_id TEXT NOT NULL,
    task_id TEXT NOT NULL,
    idx INTEGER NOT NULL,
    channel TEXT NOT NULL,
    type TEXT,
    value JSONB,
    PRIMARY KEY (thread_id, checkpoint_ns, checkpoint_id, task_id, idx)
);

-- Index for task-based lookups
CREATE INDEX IF NOT EXISTS idx_checkpoint_writes_thread_id
    ON checkpoint_writes(thread_id);

-- ============================================================

-- 3. CHECKPOINT_BLOBS TABLE
-- Stores large binary data (e.g., pickled Python objects)
CREATE TABLE IF NOT EXISTS checkpoint_blobs (
    thread_id TEXT NOT NULL,
    checkpoint_ns TEXT NOT NULL DEFAULT '',
    channel TEXT NOT NULL,
    version TEXT NOT NULL,
    type TEXT NOT NULL,
    blob BYTEA,
    PRIMARY KEY (thread_id, checkpoint_ns, channel, version)
);

-- Index for blob retrieval
CREATE INDEX IF NOT EXISTS idx_checkpoint_blobs_thread_id
    ON checkpoint_blobs(thread_id);

-- ============================================================

-- VERIFY TABLES CREATED
SELECT
    table_name,
    (
        SELECT COUNT(*)
        FROM information_schema.columns
        WHERE table_name = t.table_name
    ) as column_count
FROM information_schema.tables t
WHERE table_schema = 'public'
AND table_name IN ('checkpoints', 'checkpoint_writes', 'checkpoint_blobs')
ORDER BY table_name;

-- ============================================================
-- EXPECTED OUTPUT:
--
--    table_name        | column_count
-- ---------------------+--------------
--  checkpoint_blobs    |      6
--  checkpoint_writes   |      8
--  checkpoints         |      7
--
-- If you see all 3 tables, setup is complete!
-- ============================================================

-- OPTIONAL: View table details
-- \d checkpoints
-- \d checkpoint_writes
-- \d checkpoint_blobs
