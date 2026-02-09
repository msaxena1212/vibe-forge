# LangGraph PostgreSQL Checkpointing Implementation

## 🎯 Overview

This document describes the implementation of **Strategy 2: Checkpoints Only** for automatic state persistence using LangGraph's PostgreSQL checkpointing system.

## 📦 What Changed

### **New Dependencies**
```txt
langgraph-checkpoint-postgres>=2.0.0
psycopg[binary]>=3.1.0
```

### **New Database Tables**
- `checkpoints` - Stores state snapshots after each node
- `checkpoint_writes` - Stores pending state updates
- `checkpoint_blobs` - Stores large binary data (pickled objects)

### **Modified Files**

| File | Changes | Markers |
|------|---------|---------|
| `utils/db.py` | Added checkpointer initialization functions | `NEW CODE / ST memory implementation` |
| `graph/workflow.py` | Added `create_workflow_with_memory()` function | `NEW CODE / ST memory implementation` |
| `apps/api/routes/generate.py` | Switched to checkpoint-based state management | `OLD CODE` / `NEW CODE` |
| `apps/api/routes/report.py` | Updated to use memory-enabled workflow | `NEW CODE / ST memory implementation` |

---

## 🔧 Setup Instructions

### **Option 1: Automatic Setup (Recommended)**

```bash
# 1. Install new dependencies (using uv)
uv pip install -r requirements.txt

# 2. Run setup script (using venv Python)
.venv/Scripts/python.exe setup_checkpointing.py
```

**Note**: Make sure to use the virtual environment Python, not system Python!

### **Option 2: Manual Setup**

```bash
# 1. Install dependencies (using uv)
uv pip install langgraph-checkpoint-postgres psycopg[binary]

# 2. Run SQL script in Supabase SQL Editor
# Open Supabase dashboard → SQL Editor → New Query
# Copy contents of SUPABASE_CHECKPOINT_TABLES.sql
# Execute query

# 3. Verify tables created
SELECT table_name FROM information_schema.tables
WHERE table_name IN ('checkpoints', 'checkpoint_writes', 'checkpoint_blobs');
```

---

## 🔌 Supabase Connection Configuration

### **Recommended: Direct Connection**

Use the direct connection URL (no pooler):

```env
# .env
DATABASE_URL=postgresql://postgres.[project-ref]:[password]@aws-0-[region].pooler.supabase.com:5432/postgres
```

**Why Direct Connection?**
- ✅ No pooler compatibility issues
- ✅ Full psycopg feature support
- ✅ Prepared statements work correctly
- ✅ Best performance for checkpointing

### **Alternative: Transaction Pooler (if needed)**

```env
# Port 6543 for transaction pooler
DATABASE_URL=postgresql://postgres.[project-ref]:[password]@aws-0-[region].pooler.supabase.com:6543/postgres
```

**Note**: Transaction pooler requires `prepare_threshold=0` (already configured).

---

## 🧠 How It Works

### **Before (Manual State Management)**

```python
# 1. Save early snapshot
await store.save_snapshot(intent, initial_state, project_id)

# 2. Run workflow
async for event in workflow.astream(initial_state):
    # Manually accumulate state
    final_result = merge_state(final_result, update)

# 3. Save final snapshot
await store.save_snapshot(intent, final_result, project_id)
```

**Problems:**
- ❌ Lost progress if workflow crashes
- ❌ No intermediate state debugging
- ❌ Manual state merging logic

---

### **After (Automatic Checkpointing)**

```python
# 1. Create workflow with checkpointer
workflow = await create_workflow_with_memory()

# 2. Run with thread_id
config = {
    "configurable": {
        "thread_id": project_id
    }
}

# 3. Automatic checkpoints happen after EVERY node
async for event in workflow.astream(initial_state, config):
    # State automatically saved after each node
    pass

# 4. Retrieve final state from checkpoint (optional)
checkpointer = await get_checkpointer()
final_checkpoint = await checkpointer.aget_tuple(config)
```

**Benefits:**
- ✅ Crash recovery (resume from last checkpoint)
- ✅ Time-travel debugging (inspect any step)
- ✅ Automatic state management
- ✅ Thread-based conversation tracking

---

## 📊 Database Storage

### **What Gets Stored in Checkpoints?**

After EVERY node execution, the FULL `CodebaseState` is saved:

```sql
-- Example checkpoint after "planner" node
SELECT
    thread_id,
    checkpoint_id,
    checkpoint->'channel_values'->>'current_step' as current_step,
    checkpoint->'channel_values'->'files' as files,
    metadata->>'ts' as timestamp
FROM checkpoints
WHERE thread_id = 'abc-123-uuid'
ORDER BY metadata->>'ts' DESC
LIMIT 5;

-- Results:
-- thread_id       | checkpoint_id | current_step | files     | timestamp
-- abc-123-uuid    | step-17       | complete     | {...}     | 2026-02-07 10:35:00
-- abc-123-uuid    | step-16       | compiler     | {...}     | 2026-02-07 10:34:50
-- abc-123-uuid    | step-15       | validator    | {...}     | 2026-02-07 10:34:40
-- abc-123-uuid    | step-14       | linker       | {...}     | 2026-02-07 10:34:30
-- abc-123-uuid    | step-13       | generator    | {...}     | 2026-02-07 10:34:20
```

---

## 🎓 LLM Context vs Checkpoint Storage

### **CRITICAL DISTINCTION**

**Checkpoints (PostgreSQL)**:
- Stores FULL state for crash recovery
- Includes all files, all messages, all tokens
- NOT sent to LLM
- Used for resuming workflows

**LLM Context (What you send to agents)**:
- ONLY what you choose to include in prompts
- Example: Last 10-20 messages (not all 100)
- Controlled in each agent's code
- Prevents context window overflow

### **Example: Planner Agent**

```python
# agents/planner/agent.py

async def run_planner(state: CodebaseState) -> Dict[str, Any]:
    # Extract what you need
    user_intent = state["userIntent"]

    # Load ONLY recent messages (not all)
    recent_messages = state["messages"][-10:]  # Last 10 only

    # Build prompt for LLM
    messages = [
        SystemMessage(content=planner_prompt),
        HumanMessage(content=f"Intent: {user_intent}")
    ]

    # Add ONLY recent context
    messages.extend(recent_messages)

    # This small payload goes to LLM
    response = await llm.ainvoke(messages)
```

**Key Point**: You control what goes to LLM. Checkpoints store everything but don't affect LLM context.

---

## 🔍 Debugging with Checkpoints

### **View All Checkpoints for a Project**

```sql
SELECT
    checkpoint_id,
    checkpoint->'channel_values'->>'current_step' as step,
    checkpoint->'channel_values'->>'total_tokens' as tokens,
    LENGTH(checkpoint::text) as checkpoint_size_bytes,
    metadata
FROM checkpoints
WHERE thread_id = 'your-project-id'
ORDER BY metadata->>'ts' ASC;
```

### **Inspect State at Specific Node**

```sql
SELECT
    checkpoint->'channel_values' as full_state
FROM checkpoints
WHERE thread_id = 'your-project-id'
AND checkpoint->'channel_values'->>'current_step' = 'generator'
LIMIT 1;
```

### **Find Failed Workflows**

```sql
SELECT
    thread_id,
    checkpoint->'channel_values'->>'current_step' as last_step,
    checkpoint->'channel_values'->>'diagnostic_report' as error,
    metadata->>'ts' as failed_at
FROM checkpoints
WHERE checkpoint->'channel_values'->>'current_step' = 'build_error'
ORDER BY metadata->>'ts' DESC;
```

---

## 🚀 Advanced Features

### **1. Resume from Crash**

```python
# If workflow crashes at step 10/17, resume:
config = {"configurable": {"thread_id": "abc-123"}}
workflow = await create_workflow_with_memory()

# Automatically continues from last checkpoint
result = await workflow.ainvoke(None, config)
```

### **2. Time-Travel to Previous State**

```python
checkpointer = await get_checkpointer()

# Get checkpoint at specific step
config = {
    "configurable": {
        "thread_id": "abc-123",
        "checkpoint_id": "step-5"  # Go back to step 5
    }
}

checkpoint_tuple = await checkpointer.aget_tuple(config)
state_at_step_5 = checkpoint_tuple.checkpoint["channel_values"]
```

### **3. List All Checkpoints**

```python
checkpointer = await get_checkpointer()
config = {"configurable": {"thread_id": "abc-123"}}

# Get all checkpoints for this thread
checkpoints = []
async for checkpoint in checkpointer.alist(config):
    checkpoints.append({
        "id": checkpoint.checkpoint_id,
        "step": checkpoint.checkpoint["channel_values"]["current_step"],
        "timestamp": checkpoint.metadata.get("ts")
    })
```

---

## 📈 Performance Considerations

### **Storage Impact**

| Metric | Value |
|--------|-------|
| Checkpoints per workflow | ~17 (one per node) |
| Average checkpoint size | ~500 KB |
| Total storage per project | ~8 MB (vs 500 KB before) |
| **Trade-off** | 16x more storage for crash recovery |

### **Query Performance**

```sql
-- Fast: Get latest checkpoint (indexed)
SELECT * FROM checkpoints
WHERE thread_id = 'abc-123'
ORDER BY metadata->>'ts' DESC
LIMIT 1;

-- Slower: Search across all checkpoints
SELECT * FROM checkpoints
WHERE checkpoint @> '{"channel_values": {"current_step": "generator"}}';
```

**Recommendation**: Create indexes on frequently queried JSONB paths.

---

## 🔄 Migration from Old System

### **Data Migration (Optional)**

If you want to preserve existing project states in checkpoint format:

```python
async def migrate_existing_projects():
    from memory.project_store import project_store
    from utils.db import get_checkpointer

    # Get all projects
    projects = await project_store.get_history()

    checkpointer = await get_checkpointer()

    for project in projects:
        # Load project data
        data = await project_store.get_latest(project.id)

        # Create initial checkpoint
        config = {"configurable": {"thread_id": project.id}}

        # Save as checkpoint
        checkpoint = {
            "channel_values": {
                "files": data.get("files", {}),
                "design_tokens": data.get("design_tokens", {}),
                # ... all fields
            }
        }

        await checkpointer.aput(config, checkpoint, metadata={
            "ts": project.updated_at.isoformat(),
            "migrated": True
        })
```

---

## ⚠️ Troubleshooting

### **Error: "prepared statement does not exist"**

**Solution**: Ensure `prepare_threshold=0` in connection:

```python
# utils/db.py (already configured)
conn = await AsyncConnection.connect(
    PSYCOPG_URL,
    prepare_threshold=0  # ← This fixes it
)
```

### **Error: "server closed the connection unexpectedly"**

**Solution**: Use direct connection URL instead of session pooler.

### **Error: "checkpoints table does not exist"**

**Solution**: Run setup:

```bash
python setup_checkpointing.py
# OR manually run SUPABASE_CHECKPOINT_TABLES.sql
```

### **Checkpoint not saving**

**Checklist**:
1. ✅ Did you use `create_workflow_with_memory()`?
2. ✅ Did you pass `thread_id` in config?
3. ✅ Is `autocommit=True` in connection?
4. ✅ Did you run `checkpointer.setup()`?

---

## 📚 References

- [LangGraph Checkpoint Postgres (PyPI)](https://pypi.org/project/langgraph-checkpoint-postgres/)
- [LangGraph Checkpointing Docs](https://reference.langchain.com/python/langgraph/checkpoints/)
- [AsyncPostgresSaver Internals](https://blog.lordpatil.com/posts/langgraph-postgres-checkpointer/)
- [Supabase Connection Guide](https://medium.com/@papansarkar101/supabase-connection-scaling-the-essential-guide-for-fastapi-developers-2dc5c428b638)
- [psycopg AsyncConnection Docs](https://www.psycopg.org/psycopg3/docs/api/connections.html)

---

## ✅ Verification Checklist

After setup, verify:

- [ ] New packages installed (`pip list | grep -E "langgraph-checkpoint-postgres|psycopg"`)
- [ ] Checkpoint tables exist in Supabase (`checkpoints`, `checkpoint_writes`, `checkpoint_blobs`)
- [ ] Workflow compiles with checkpointer (`workflow = await create_workflow_with_memory()`)
- [ ] Checkpoints are being saved (query `checkpoints` table after test run)
- [ ] Chat messages still saved to `chat_message` table
- [ ] Frontend still receives streaming updates

---

## 🎉 Success Indicators

You'll know it's working when:

1. **Checkpoint table populates**: After running a workflow, you see ~17 rows in `checkpoints` table
2. **Crash recovery works**: If you kill the server mid-workflow, you can resume
3. **State inspection works**: You can query intermediate states from `checkpoints` table
4. **No manual saves needed**: Old `save_snapshot()` calls are commented out

---

**Implementation Date**: February 7, 2026
**Strategy**: 2 (Checkpoints Only)
**Connection Method**: Direct Connection (Recommended)
**Storage Overhead**: ~16x (acceptable for crash recovery benefits)
