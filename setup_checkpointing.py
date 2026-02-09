#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Setup script for LangGraph PostgreSQL Checkpointing

This script initializes the checkpoint tables in Supabase.
Run this ONCE after installing the new packages.

Usage:
    .venv/Scripts/python.exe setup_checkpointing.py
"""

import asyncio
import sys
import selectors

# Fix Unicode encoding for Windows console
if sys.platform == 'win32':
    sys.stdout.reconfigure(encoding='utf-8')
    # Fix event loop for psycopg on Windows
    asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())

from utils.db import init_db, init_checkpointer

async def main():
    print("=" * 60)
    print("LANGGRAPH POSTGRESQL CHECKPOINTING SETUP")
    print("=" * 60)
    print()

    # Step 1: Initialize your application tables
    print("Step 1: Initializing application tables (project, chat_message, generation_log)...")
    try:
        await init_db()
        print("[OK] Application tables initialized successfully!")
    except Exception as e:
        print(f"[WARN] Failed to initialize application tables: {e}")
        print("       This might be okay if tables already exist.")
    print()

    # Step 2: Initialize checkpoint tables
    print("Step 2: Initializing checkpoint tables (checkpoints, checkpoint_writes, checkpoint_blobs)...")
    try:
        await init_checkpointer()
        print("[OK] Checkpoint tables initialized successfully!")
    except Exception as e:
        print(f"[ERROR] Failed to initialize checkpoint tables: {e}")
        print("        You may need to run SUPABASE_CHECKPOINT_TABLES.sql manually.")
        import traceback
        traceback.print_exc()
        return
    print()

    print("=" * 60)
    print("SETUP COMPLETE!")
    print("=" * 60)
    print()
    print("Next steps:")
    print("1. Start your FastAPI server: uvicorn apps.api.main:app --reload")
    print("2. Test a project generation")
    print("3. Check checkpoints table in Supabase to see automatic saves")
    print()
    print("Verification query:")
    print("  SELECT thread_id, checkpoint_id, metadata")
    print("  FROM checkpoints")
    print("  ORDER BY metadata->>'ts' DESC")
    print("  LIMIT 5;")
    print()

if __name__ == "__main__":
    asyncio.run(main())
