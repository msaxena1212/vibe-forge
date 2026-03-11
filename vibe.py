import asyncio
import os
import json
import uuid
from typing import Optional
from rich.console import Console
from rich.panel import Panel
from rich.live import Live
from rich.table import Table
from rich.progress import Progress, SpinnerColumn, TextColumn
from rich.markdown import Markdown
from dotenv import load_dotenv

from graph.workflow import create_workflow
from graph.state import CodebaseState
from langchain_core.messages import HumanMessage, AIMessage

# Load environment variables
load_dotenv()

console = Console()

NODE_DISPLAY = {
    "router": "[cyan]🧭 Router[/cyan]",
    "planner": "[magenta]🛸 Architect[/magenta]",
    "assigner": "[blue]📋 Assigner[/blue]",
    "seeker": "[yellow]🔍 Seeker[/yellow]",
    "copywriter": "[green]✒️ Copywriter[/green]",
    "image_generator": "[purple]🖼️ Artist[/purple]",
    "generator": "[bold white]💻 Developer[/bold white]",
    "backend_architect": "[bold cyan]⚙️ Backend[/bold cyan]",
    "react_specialist": "[bold blue]⚛️ React[/bold blue]",
    "linker": "[bold yellow]🔗 Linker[/bold yellow]",
    "ui_specialist": "[bold magenta]💎 UI Pro[/bold magenta]",
    "seo_specialist": "[bold green]🚀 SEO Specialist[/bold green]",
    "validator": "[bold red]🛡️ Validator[/bold red]",
    "compiler": "[bold orange1]⚙️ Compiler[/bold orange1]",
    "editor": "[bold blue]🔧 Editor[/bold blue]",
    "debugger": "[bold red]🩹 Debugger[/bold red]",
    "chatter": "[bold green]💬 Liaison[/bold green]",
    "deployer": "[bold green]🚀 Deployer[/bold green]"
}

async def run_vibe_cli(intent: str, project_id: Optional[str] = None):
    active_project_id = project_id or str(uuid.uuid4())
    
    console.print(Panel(f"[bold green]VibeForge CLI v1.0[/bold green]\n[dim]Project ID: {active_project_id}[/dim]", border_style="green"))
    console.print(f"[bold cyan]User Intent:[/bold cyan] {intent}\n")

    workflow = create_workflow()
    initial_state = CodebaseState(
        files={},
        dependencyGraph={},
        framework="react",
        userIntent=intent,
        messages=[],
        reasoning="",
        design_tokens={},
        plan_summary="",
        copy_data={},
        seo_report={},
        images_to_generate=[],
        diagnostic_report="",
        current_step="start",
        total_tokens=0,
        token_usage={},
        project_id=active_project_id,
        retry_count=0,
        errors=[]
    )

    with Progress(
        SpinnerColumn(),
        TextColumn("[progress.description]{task.description}"),
        console=console,
        transient=True
    ) as progress:
        task = progress.add_task("[cyan]Waking up VibeForge...", total=None)
        
        final_state = initial_state
        async for event in workflow.astream(initial_state, config={"recursion_limit": 250}):
            for node_name, update in event.items():
                display_name = NODE_DISPLAY.get(node_name, f"[white]{node_name}[/white]")
                progress.update(task, description=f"{display_name} is working...")
                
                # Console logs from agents
                if "logs" in update:
                    for log in update["logs"]:
                        source = log.get("source", "system")
                        content = log.get("content", "")
                        if source == "compiler":
                            console.print(f"  [grey42][{source.upper()}][/grey42] {content}")
                        elif source == "error":
                            console.print(f"  [bold red][ERROR][/bold red] {content}")
                        else:
                            console.print(f"  [dim][{source.upper()}][/dim] {content}")

                # Reasoning update
                if "reasoning" in update and update["reasoning"]:
                    # Optional: Print brief reasoning
                    pass

                # Diagnostic Report
                if "diagnostic_report" in update and update["diagnostic_report"]:
                    # Only print if it looks like an error
                    if "failure" in update["diagnostic_report"].lower() or "error" in update["diagnostic_report"].lower():
                         console.print(f"  [bold yellow]⚠ Diagnostic:[/bold yellow] {update['diagnostic_report'][:200]}...")

                # Merge state
                for k, v in update.items():
                    if k == "total_tokens":
                        final_state["total_tokens"] = final_state.get("total_tokens", 0) + v
                    elif k == "token_usage":
                        usage = final_state.get("token_usage", {})
                        for ag, val in v.items():
                            usage[ag] = usage.get(ag, 0) + val
                        final_state["token_usage"] = usage
                    else:
                        final_state[k] = v

    # --- FINAL OUTPUT ---
    console.print("\n" + "="*50)
    console.print("[bold green]✨ PROJECT GENERATION COMPLETE! ✨[/bold green]")
    console.print(f"[bold cyan]Local Path:[/bold cyan] [underline].\\frontend\\p\\{active_project_id}[/underline]")
    
    # Usage Table
    table = Table(title="Usage Metrics", box=None)
    table.add_column("Agent", style="cyan")
    table.add_column("Tokens", style="magenta")
    
    usage = final_state.get("token_usage", {})
    for agent, tokens in usage.items():
        table.add_row(agent.capitalize(), str(tokens))
    
    table.add_row("[bold]Total[/bold]", f"[bold]{final_state.get('total_tokens', 0)}[/bold]")
    console.print(table)
    
    if final_state.get("reasoning"):
        console.print(Panel(Markdown(final_state["reasoning"]), title="Architect's Note", border_style="blue"))

    console.print(f"\n[bold green]Success![/bold green] You can now open the project or run [bold cyan]npm run dev[/bold cyan] in the project directory.")

if __name__ == "__main__":
    import sys
    if len(sys.argv) < 2:
        console.print("[bold red]Error:[/bold red] Please provide an intent. Example: [italic]python vibe.py \"build a pokemon dashboard\"[/italic]")
        sys.exit(1)
    
    user_intent = " ".join(sys.argv[1:])
    asyncio.run(run_vibe_cli(user_intent))
