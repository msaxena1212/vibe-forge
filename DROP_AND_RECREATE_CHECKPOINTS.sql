-- ============================================================
-- DROP AND RECREATE CHECKPOINT TABLES
-- ============================================================
-- Run this in Supabase SQL Editor to fix schema mismatch
-- After running this, run: .venv/Scripts/python.exe setup_checkpointing.py
-- ============================================================

-- Drop existing tables (cascade to remove dependent objects)
DROP TABLE IF EXISTS checkpoint_writes CASCADE;
DROP TABLE IF EXISTS checkpoint_blobs CASCADE;
DROP TABLE IF EXISTS checkpoints CASCADE;

-- Verify tables are dropped
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
AND table_name IN ('checkpoints', 'checkpoint_writes', 'checkpoint_blobs');

-- Expected: 0 rows (all tables dropped)

-- ============================================================
-- NEXT STEP: Run setup_checkpointing.py to create tables with correct schema
-- Command: .venv/Scripts/python.exe setup_checkpointing.py
-- ============================================================
