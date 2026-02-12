# Vibe LangGraph Platform

A generative coding platform inspired by Lovable/Antigravity, powered by LangGraph.

## Architecture

- **Apps**: FastAPI backend
- **Agents**: Guardrail (Safety), Planner, Generator, Linker, Editor, Validator, UI Specialist, SEO Specialist, Chatter
- **Graph**: LangGraph state machine (See [LOGIC.md](./LOGIC.md) for details)
- **Memory**: PostgreSQL-backed checkpointing with thread-id persistence (LangGraph Checkpointer)

## Key Features
- **Dashboard 2.0**: High-fidelity "Command Center" with Chart.js analytics and real-time stats.
- **Mobile-First Design**: Universal responsive navigation with glassmorphism overlays.
- **Premium Interactions**: Interaction Observer reveal effects and smooth scroll physics.
- **Input Sanitization**: Built-in safety layer to reject malicious or irrelevant requests.
- **Resilient AI**: Automated model fallback and retry logic for production stability.


## Setup

1. Install dependencies:
   ```bash
   pip install -r requirements.txt
   # or
   pip install .
   ```

2. Set environment variables:
   ```bash
   cp .env.example .env
   ```

3. Run with Docker:
   ```bash
   docker-compose up
   ```

4. Or run locally:
   ```bash
   uvicorn apps.api.main:app --reload
   ```

## Usage

- **Action (Unified)**: POST `/api/v1/action` (Handles everything from chatter to code generation)
- **Generate (Legacy)**: POST `/api/v1/generate`
- **Edit (Legacy)**: POST `/api/v1/edit`
