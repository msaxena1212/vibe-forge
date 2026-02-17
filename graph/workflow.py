from langgraph.graph import StateGraph, END
from .state import CodebaseState
from agents.router.agent import run_router
from agents.planner.agent import run_planner
from agents.copywriter.agent import run_copywriter
from agents.image_generator.agent import run_image_generator
from agents.generator.agent import run_generator
from agents.linker.agent import run_linker
from agents.validator.agent import run_validator
from agents.editor.agent import run_editor
from agents.seo_specialist.agent import run_seo_specialist
from agents.guardrail.agent import run_guardrail
from agents.credentials.agent import run_credentials_agent
from agents.assigner.agent import run_assigner
from agents.seeker.agent import run_seeker
from agents.fetch_images.agent import run_fetch_images
from agents.backend_architect.agent import run_backend_architect
from agents.react_specialist.agent import run_react_specialist
from agents.ui_specialist.agent import run_ui_specialist
from agents.compiler.agent import run_compiler
from agents.debugger.agent import run_debugger
from agents.chatter.agent import run_chatter
from .router import route_request, route_validator, route_assignments, route_compiler, route_debugger, route_editor

# ============================================================
# LANGSMITH TRACING INTEGRATION - ADDED
# ============================================================
# Import langsmith for optional custom tracing
# All LangGraph nodes are automatically traced when LANGCHAIN_TRACING_V2=true
# Use @traceable decorator for custom functions that need explicit tracing
try:
    from langsmith import traceable
    LANGSMITH_AVAILABLE = True
except ImportError:
    LANGSMITH_AVAILABLE = False
    # Define a no-op decorator if langsmith is not installed
    def traceable(func=None, *, name=None, run_type=None, **kwargs):
        """No-op decorator when LangSmith is not available"""
        if func is None:
            return lambda f: f
        return func
# ============================================================

def create_workflow(entry_point: str = "router"):
    workflow = StateGraph(CodebaseState)

    # Core Nodes
    workflow.add_node("router", run_router)
    workflow.add_node("planner", run_planner)
    workflow.add_node("assigner", run_assigner)
    workflow.add_node("seeker", run_seeker)
    workflow.add_node("copywriter", run_copywriter)
    workflow.add_node("fetch_images", run_fetch_images)
    workflow.add_node("image_generator", run_image_generator)
    workflow.add_node("generator", run_generator)
    workflow.add_node("linker", run_linker)
    workflow.add_node("ui_specialist", run_ui_specialist)
    workflow.add_node("seo_specialist", run_seo_specialist)
    workflow.add_node("validator", run_validator)
    workflow.add_node("compiler", run_compiler)  # NEW NODE
    workflow.add_node("editor", run_editor)
    workflow.add_node("debugger", run_debugger)
    workflow.add_node("chatter", run_chatter)
    workflow.add_node("guardrail", run_guardrail)
    
    # Advanced Capability Nodes
    workflow.add_node("credentials_agent", run_credentials_agent)
    workflow.add_node("backend_architect", run_backend_architect)
    workflow.add_node("react_specialist", run_react_specialist)

    # Orchestration - Use provided entry point
    # VFS: Guardrail always runs first for safety, even if entry_point is forced
    workflow.set_entry_point("guardrail")
    
    workflow.add_conditional_edges(
        "guardrail",
        route_safety,
        {
            "router": "router",
            "chatter": "chatter"
        }
    )
    
    workflow.add_conditional_edges(
        "router",
        route_request,
        {
            "planner": "planner",
            "editor": "editor",
            "chatter": "chatter"
        }
    )

    # Linear Progression Spine
    workflow.add_edge("planner", "assigner")
    
    # Conditional Fork from Assigner
    workflow.add_conditional_edges(
        "assigner",
        route_assignments,
        {
            "credentials_agent": "credentials_agent",
            "backend_architect": "backend_architect",
            "react_specialist": "react_specialist",
            "seeker": "seeker"
        }
    )
    
    workflow.add_edge("seeker", "copywriter")
    workflow.add_edge("credentials_agent", "assigner")
    workflow.add_edge("backend_architect", "assigner")
    workflow.add_edge("react_specialist", "assigner")
    
    workflow.add_edge("copywriter", "fetch_images")
    workflow.add_edge("fetch_images", "image_generator")
    workflow.add_edge("image_generator", "generator")
    workflow.add_edge("generator", "ui_specialist")
    workflow.add_edge("ui_specialist", "seo_specialist")
    workflow.add_edge("seo_specialist", "linker")
    workflow.add_edge("linker", "validator")
    
    # Self-Healing & Modification Loop
    workflow.add_conditional_edges(
        "validator",
        route_validator,
        {
            "editor": "editor",
            "debugger": "debugger",
            "compiler": "compiler", # Update routing
            "end": END
        }
    )

    # Compiler Routing
    workflow.add_conditional_edges(
        "compiler",
        route_compiler,
        {
            "debugger": "debugger", # Build failed -> Debug
            "editor": "editor",     # Escalation -> Rewrite
            "compiler": "compiler", # Next Phase
            "end": END              # Everything passed -> Done
        }
    )
    
    # Post-Fix Routing
    workflow.add_conditional_edges(
        "debugger",
        route_debugger,
        {
            "compiler": "compiler", # Build fix -> Back to compiler
            "linker": "linker"      # Logic fix -> Linker audit
        }
    )

    # Editor routing: direct user edits → END, self-healing edits → linker
    workflow.add_conditional_edges(
        "editor",
        route_editor,
        {
            "linker": "linker",  # Self-healing: re-audit after fix
            "end": END           # Direct edit: done
        }
    )
    workflow.add_edge("chatter", END)

    # ============================================================
    # LANGSMITH AUTOMATIC TRACING - ADDED
    # ============================================================
    # When compiled, this workflow is automatically traced by LangSmith
    # if LANGCHAIN_TRACING_V2=true is set in environment variables.
    #
    # View traces at: https://smith.langchain.com/
    # Each node execution, state transition, and LLM call will be logged.
    #
    # Trace hierarchy:
    # - Workflow Run (top-level)
    #   ├── router (node)
    #   ├── planner (node)
    #   ├── assigner (node)
    #   ├── ... (all other nodes)
    #   └── Each agent's LLM calls (nested)
    # ============================================================

    # ============================================================
    # OLD CODE: Workflow compiled WITHOUT checkpointing
    # ============================================================
    # return workflow.compile()
    # ============================================================

    # ============================================================
    # NEW CODE / ST memory implementation: Compile WITHOUT checkpointer
    # (Checkpointer added dynamically in create_workflow_with_memory)
    # ============================================================
    return workflow.compile()

# ============================================================
# NEW CODE / ST memory implementation: Create workflow with checkpointing
# ============================================================
async def create_workflow_with_memory(entry_point: str = "router"):
    """
    Create LangGraph workflow WITH PostgreSQL checkpointing enabled.

    This enables:
    - Automatic state saving after EVERY node execution
    - Crash recovery (resume from last checkpoint)
    - Time-travel debugging (inspect state at any step)
    - Thread-based conversation management
    - Configurable entry point for edit/debug/chat paths

    Usage:
        workflow = await create_workflow_with_memory(entry_point="editor")
        config = {"configurable": {"thread_id": project_id}}
        async for event in workflow.astream(initial_state, config):
            # Automatic checkpointing happens here
            pass
    """
    from utils.db import get_checkpointer

    # Get checkpointer instance
    checkpointer = await get_checkpointer()

    # Create base workflow
    workflow = StateGraph(CodebaseState)

    # Add all nodes (same as create_workflow)
    workflow.add_node("router", run_router)
    workflow.add_node("planner", run_planner)
    workflow.add_node("assigner", run_assigner)
    workflow.add_node("seeker", run_seeker)
    workflow.add_node("copywriter", run_copywriter)
    workflow.add_node("fetch_images", run_fetch_images)
    workflow.add_node("image_generator", run_image_generator)
    workflow.add_node("generator", run_generator)
    workflow.add_node("linker", run_linker)
    workflow.add_node("ui_specialist", run_ui_specialist)
    workflow.add_node("seo_specialist", run_seo_specialist)
    workflow.add_node("validator", run_validator)
    workflow.add_node("compiler", run_compiler)
    workflow.add_node("editor", run_editor)
    workflow.add_node("debugger", run_debugger)
    workflow.add_node("chatter", run_chatter)
    workflow.add_node("guardrail", run_guardrail)
    workflow.add_node("credentials_agent", run_credentials_agent)
    workflow.add_node("backend_architect", run_backend_architect)
    workflow.add_node("react_specialist", run_react_specialist)

    # Set entry point (configurable for edit/debug/chat paths)
    workflow.set_entry_point(entry_point)

    # Add all edges (same as create_workflow)
    workflow.add_conditional_edges(
        "router",
        route_request,
        {
            "planner": "planner",
            "editor": "editor",
            "chatter": "chatter"
        }
    )

    workflow.add_edge("planner", "assigner")

    workflow.add_conditional_edges(
        "assigner",
        route_assignments,
        {
            "credentials_agent": "credentials_agent",
            "backend_architect": "backend_architect",
            "react_specialist": "react_specialist",
            "seeker": "seeker"
        }
    )

    workflow.add_edge("seeker", "copywriter")
    workflow.add_edge("credentials_agent", "assigner")
    workflow.add_edge("backend_architect", "assigner")
    workflow.add_edge("react_specialist", "assigner")

    workflow.add_edge("copywriter", "fetch_images")
    workflow.add_edge("fetch_images", "image_generator")
    workflow.add_edge("image_generator", "generator")
    workflow.add_edge("generator", "ui_specialist")
    workflow.add_edge("ui_specialist", "seo_specialist")
    workflow.add_edge("seo_specialist", "linker")
    workflow.add_edge("linker", "validator")

    workflow.add_conditional_edges(
        "validator",
        route_validator,
        {
            "editor": "editor",
            "debugger": "debugger",
            "compiler": "compiler",
            "end": END
        }
    )

    workflow.add_conditional_edges(
        "compiler",
        route_compiler,
        {
            "debugger": "debugger",
            "editor": "editor",
            "compiler": "compiler",
            "end": END
        }
    )

    workflow.add_conditional_edges(
        "debugger",
        route_debugger,
        {
            "compiler": "compiler",
            "linker": "linker"
        }
    )

    # Editor routing: direct user edits → END, self-healing edits → linker
    workflow.add_conditional_edges(
        "editor",
        route_editor,
        {
            "linker": "linker",
            "end": END
        }
    )
    workflow.add_edge("chatter", END)

    # ============================================================
    # KEY DIFFERENCE: Compile WITH checkpointer
    # ============================================================
    return workflow.compile(checkpointer=checkpointer)
# ============================================================
