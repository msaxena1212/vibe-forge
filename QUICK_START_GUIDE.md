# Quick Start Guide: PostgreSQL Checkpointing

## 🚀 Installation (3 Steps)

### Step 1: Install Dependencies
```bash
# Use uv pip to install in virtual environment
uv pip install -r requirements.txt
```

This installs:
- `langgraph-checkpoint-postgres>=2.0.0`
- `psycopg[binary]>=3.1.0`

---

### Step 2: Create Checkpoint Tables

**Option A: Automatic (Recommended)**
```bash
# Use venv Python (important!)
.venv/Scripts/python.exe setup_checkpointing.py

# OR on Linux/Mac:
# .venv/bin/python setup_checkpointing.py
```

**Option B: Manual (Supabase SQL Editor)**
1. Open Supabase Dashboard → SQL Editor
2. Create new query
3. Copy entire contents of `SUPABASE_CHECKPOINT_TABLES.sql`
4. Run query
5. Verify 3 tables created: `checkpoints`, `checkpoint_writes`, `checkpoint_blobs`

---

### Step 3: Verify Installation
```bash
# Use venv Python
.venv/Scripts/python.exe verify_checkpointing.py

# OR on Linux/Mac:
# .venv/bin/python verify_checkpointing.py
```

Expected output:
```
✓ Checking environment variables...
  ✅ DATABASE_URL found

✓ Checking installed packages...
  ✅ psycopg version: 3.x.x
  ✅ langgraph-checkpoint-postgres installed

✓ Checking database connection...
  ✅ Connected to PostgreSQL

✓ Checking checkpoint tables...
  ✅ All checkpoint tables exist:
     - checkpoint_blobs
     - checkpoint_writes
     - checkpoints

✓ Testing checkpointer initialization...
  ✅ AsyncPostgresSaver initialized successfully

✓ Testing checkpoint save...
  ✅ Checkpoint save and retrieve working

✓ Testing workflow compilation...
  ✅ Workflow compiled with checkpointer successfully

✅ ALL CHECKS PASSED!
```

---

## 🔌 Supabase Connection URL

### **Use Direct Connection (Recommended)**

In your `.env` file:
```env
DATABASE_URL=postgresql://postgres.[project-ref]:[password]@aws-0-[region].pooler.supabase.com:5432/postgres
```

**Find this in Supabase:**
1. Project Settings → Database → Connection String
2. Select "URI" tab (NOT "Connection Pooling")
3. Copy the URL

**Why Direct?**
- ✅ No pooler issues
- ✅ Full feature support
- ✅ Best for checkpointing

---

## 🎯 What Changed?

### **Before (Manual State Management)**
```python
# 1. Save snapshot at start
await store.save_snapshot(intent, state, project_id)

# 2. Run workflow
async for event in workflow.astream(state):
    final_state = merge(final_state, event)

# 3. Save snapshot at end
await store.save_snapshot(intent, final_state, project_id)
```

**Problem**: Crash between start and end = lost progress.

---

### **After (Automatic Checkpointing)**
```python
# 1. Create workflow with memory
workflow = await create_workflow_with_memory()

# 2. Run with thread_id
config = {"configurable": {"thread_id": project_id}}

# 3. Automatic saves after EVERY node
async for event in workflow.astream(state, config):
    # State saved automatically after each node
    pass
```

**Benefit**: Crash at any point = resume from last node.

---

## 🧠 Important: LLM Context vs Checkpoints

### **What Checkpoints Store**
```python
# After EVERY node, saves FULL state to PostgreSQL:
{
    "files": {...},           # All 50 files
    "messages": [...],        # All 100 chat messages
    "design_tokens": {...},
    "total_tokens": 15420,
    # ... everything
}
```
☝️ This is for **crash recovery**, NOT sent to LLM.

---

### **What Goes to LLM**
```python
# In each agent, YOU control what's sent:
async def run_planner(state: CodebaseState):
    # Only load RECENT messages (not all 100)
    recent_messages = state["messages"][-10:]  # Last 10 only

    # Build small prompt
    messages = [
        SystemMessage(content=planner_prompt),
        HumanMessage(content=state["userIntent"])
    ]
    messages.extend(recent_messages)  # Add only 10 messages

    # This small payload goes to LLM
    response = await llm.ainvoke(messages)
```

**Key Point**: Checkpoints = Full backup. LLM context = What you choose.

---

## 📊 Where Data Lives

### **Old System (Your Tables)**
```sql
-- Still exist! Still used for chat messages
project              -- Your application data
chat_message         -- Your chat history (still used!)
generation_log       -- Your logs
```

### **New System (Checkpoint Tables)**
```sql
-- Created automatically by AsyncPostgresSaver
checkpoints          -- State snapshots (~17 per project)
checkpoint_writes    -- Pending updates
checkpoint_blobs     -- Large binary data
```

**Both coexist!** Old tables for chat, new tables for state recovery.

---

## 🔍 Testing It Works

### **1. Generate a Project**
```bash
# Start server
uvicorn apps.api.main:app --reload

# Use the unified Action API (recommended)
# POST /api/v1/action/
# Body: { "intent": "Create a simple blog", "project_id": "optional-id" }
```

### **2. Check Checkpoints Table**

In Supabase SQL Editor:
```sql
SELECT
    thread_id,
    checkpoint->'channel_values'->>'current_step' as step,
    metadata->>'ts' as timestamp
FROM checkpoints
ORDER BY metadata->>'ts' DESC
LIMIT 20;
```

Expected result: ~17 rows per project (one per node).

### **3. Verify Chat Messages Still Work**
```sql
SELECT * FROM chat_message
ORDER BY created_at DESC
LIMIT 10;
```

Should see user and assistant messages.

---

## 🛠️ Troubleshooting

### **"prepared statement does not exist"**
- ✅ Fixed: `prepare_threshold=0` already configured
- If still happens: Use direct connection URL (not pooler)

### **"checkpoints table does not exist"**
```bash
python setup_checkpointing.py
# OR manually run SUPABASE_CHECKPOINT_TABLES.sql
```

### **"Failed to initialize checkpointer"**
Check `.env` file:
```env
DATABASE_URL=postgresql://... (must start with postgresql://)
```

### **Checkpoints not saving**
Verify workflow is using memory:
```python
# In apps/api/routes/action.py, should see:
workflow = await create_workflow_with_memory()  # ✅ Correct

# The unified endpoint handles everything!
```

---

## 📈 Storage Impact

| Before | After |
|--------|-------|
| 500 KB per project | 8 MB per project |
| 1 state snapshot | 17 state snapshots |
| No crash recovery | Full crash recovery |

**Trade-off**: 16x more storage for 100% crash recovery.

---

## 🎉 Success Checklist

- [ ] Dependencies installed
- [ ] Checkpoint tables created in Supabase
- [ ] `verify_checkpointing.py` passes all checks
- [ ] Test project generates successfully
- [ ] `checkpoints` table has ~17 rows per project
- [ ] `chat_message` table still has messages
- [ ] Frontend still works normally

---

## 📚 Learn More

- `CHECKPOINTING_IMPLEMENTATION.md` - Full technical details
- `SUPABASE_CHECKPOINT_TABLES.sql` - Table creation script
- `setup_checkpointing.py` - Automated setup
- `verify_checkpointing.py` - Verification tests

---

## 🆘 Need Help?

**Common Questions:**

**Q: Do I need to change my existing code?**
A: No! Old code is commented out, new code is marked. Just install and setup.

**Q: Will this break my existing projects?**
A: No! Old projects continue working. New projects use checkpointing.

**Q: Can I switch back?**
A: Yes! Uncomment old code, comment new code. Tables remain separate.

**Q: Does this affect LLM token usage?**
A: No! Checkpoints stored in database, not sent to LLM.

---

**Implementation Date**: February 7, 2026
**Version**: 1.0
**Status**: Ready for Production
