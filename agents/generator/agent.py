import json
import os
import re
import hashlib
from langchain_core.messages import SystemMessage, HumanMessage
from utils.llm import get_llm, extract_tokens, resilient_call
from utils.formatter import parse_json_dict
from graph.state import CodebaseState

async def run_generator(state: CodebaseState):
    print("\n=== [GENERATOR STARTING] ===")
    llm = get_llm()
    plan = state.get("plan", {})
    files_to_create = plan.get("files", [])
    
    generated_files = state.get("files", {}).copy()
    total_tokens = state.get("total_tokens", 0)
    
    # Load prompt
    current_dir = os.path.dirname(os.path.abspath(__file__))
    prompt_path = os.path.join(current_dir, "prompt.md")
    
    with open(prompt_path, "r", encoding="utf-8") as f:
        system_prompt_template = f.read()

    total_gen_tokens = 0
    proposed_patches = []
    
    # Context Fetching
    reasoning = state.get("reasoning", "")
    plan_summary = state.get("plan_summary", "")
    user_intent = state.get("userIntent", "high-end")
    framework = state.get("framework", "react")
    history = state.get("history", [])
    design_tokens = state.get("design_tokens", {})
    mock_data = state.get("mock_data", {})
    copy_data = state.get("copy_data", {})
    generated_images = state.get("files", {}) # Use existing files as potential asset sources
    
    for file_info in files_to_create:
        path = file_info.get("path")
        description = file_info.get("description")
        
        # SKIP GENERATION IF ALREADY HANDLED BY SPECIALIST
        if path in generated_files and generated_files[path].get("lastEditedBy") in ["backend_architect", "react_specialist"]:
            print(f"Skipping generation for {path} (already handled by {generated_files[path]['lastEditedBy']})")
            continue
            
        # REACT CONTEXT INJECTION
        current_context = ""
        if "src/App.jsx" in generated_files:
             current_context += f"\n\n[REFERENCE FILE: src/App.jsx]\n{generated_files['src/App.jsx']['content']}\n[END REFERENCE]"
        
        components_created = [k for k in generated_files.keys() if isinstance(k, str) and "components/" in k]
        if components_created:
            current_context += f"\n\n[EXISTING COMPONENTS]: {', '.join(components_created)}"   

        messages = [
            SystemMessage(content=system_prompt_template)
        ] + history + [
            HumanMessage(content=f"Generate the file: {path}\nDescription: {description}\n\nProject Reasoning: {reasoning}\nTechnical Plan: {plan_summary}\n\nExisting State: {str(generated_files.keys())}\nDesign Tokens: {json.dumps(design_tokens)}\nMock Data: {json.dumps(mock_data)}\nCopy Data: {json.dumps(copy_data)}\nAvailable Assets: {json.dumps(generated_images)}{current_context}\n\n[LOGIC INJECTION]: You MUST generate explicitly styled components. Use 'style={{}}' for background-images, gradients, or dynamic values to match the '{user_intent}' vibe. Use Tailwind for structure. DO NOT RETURN PLAIN HTML.")
        ]
        
        try:
            response = await resilient_call(llm.ainvoke, messages, agent_name="generator")
            tokens = extract_tokens(response)
            total_gen_tokens += tokens
            content = response.content
                
            # Clean and parse JSON
            content = content.strip()
            if content.startswith("```json"):
                content = content[7:]
            if content.endswith("```"):
                content = content[:-3]
            content = content.strip()
            
            response_json = parse_json_dict(content)
            operations = response_json.get("operations", [])
            
            for op in operations:
                op_type = op.get("type")
                op_path = op.get("path")
                op_content = op.get("content")
                op_desc = op.get("description", f"{op_type} {op_path}")
                
                if not op_path or not op_content:
                    continue
                
                # PATH ENFORCEMENT: Ensure React code goes to src/
                root_allowlist = [
                    "package.json", "vite.config.js", "tailwind.config.js", "postcss.config.js", 
                    "index.html", ".gitignore", "README.md", ".env", "prisma/schema.prisma",
                    "public/index.html", "tsconfig.json", "jsconfig.json", "eslint.config.js",
                    "server.js", "Dockerfile", "docker-compose.yml"
                ]
                
                # Normalizing path separator and cleaning dots
                clean_path = op_path.replace("\\", "/").strip("./")
                
                if clean_path.startswith("services/"):
                     # OLD BACKEND PATH: Move to backend/
                     print(f"[PATH CORRECTION] Moving {clean_path} to backend/{clean_path.replace('services/', '')}")
                     clean_path = f"backend/{clean_path.replace('services/', '')}"
                elif clean_path in root_allowlist or clean_path.startswith("."):
                     # Files starting with . (like .env, .gitignore) should stay root
                     if clean_path == "public/index.html":
                           print(f"[PATH CORRECTION] Moving {clean_path} to index.html")
                           clean_path = "index.html"
                elif clean_path.startswith("public/"):
                     pass
                elif not clean_path.startswith("src/"):
                     # Force src/ prefix for everything else (code, styles, etc)
                     if not clean_path.startswith("backend/") and not clean_path.startswith("frontend/"):
                        print(f"[PATH CORRECTION] Moving {clean_path} to src/{clean_path}")
                        clean_path = f"src/{clean_path}"
                
                # APPLY MONOREPO PREFIX FOR FULLSTACK
                if framework == "fullstack":
                    # List of files that stay at root
                    root_files = [".env", "package.json", ".gitignore", "README.md", "docker-compose.yml", "Dockerfile"]
                    if clean_path not in root_files and not clean_path.startswith("backend/") and not clean_path.startswith("frontend/"):
                        print(f"[MONOREPO PREFIX] Adding frontend/ to {clean_path}")
                        # Special case: index.html at root should be moved to frontend/
                        if clean_path == "index.html":
                            clean_path = "frontend/index.html"
                        else:
                            clean_path = f"frontend/{clean_path}"

                op_path = clean_path
                
                if clean_path == "index.html" or clean_path == "frontend/index.html":
                    # Fix: Use relative paths for Vite resolution
                    op_content = re.sub(r'src="/src/index\.jsx"', 'src="./src/index.jsx"', op_content)
                    op_content = re.sub(r'src="src/index\.jsx"', 'src="./src/index.jsx"', op_content)
                
                # ESM SAFETY: Enforce export default for config files in type: module projects
                config_files = ["vite.config.js", "tailwind.config.js", "postcss.config.js", "frontend/vite.config.js", "frontend/tailwind.config.js", "frontend/postcss.config.js"]
                if clean_path in config_files:
                    if "module.exports" in op_content:
                        print(f"[ESM CORRECTION] Converting CommonJS to ESM for {clean_path}")
                        op_content = op_content.replace("module.exports =", "export default")
                        op_content = op_content.replace("module.exports=", "export default")

                # DIRECT ACT: Update State & Persist
                generated_files[op_path] = {
                    "content": op_content,
                    "lastEditedBy": "generator"
                }

                # ============================================================
                # OLD CODE (Pre-VFS): Write files to server disk
                # VFS: Files are now sent to client via SSE and stored in
                # browser IndexedDB + WebContainer. No server disk write needed.
                # ============================================================
                # try:
                #     project_id = state.get("project_id")
                #     if not project_id:
                #          import uuid
                #          project_id = str(uuid.uuid4())
                #          state["project_id"] = project_id
                #
                #     full_path = os.path.join("frontend", "p", project_id, op_path)
                #     os.makedirs(os.path.dirname(full_path), exist_ok=True)
                #     with open(full_path, "w", encoding="utf-8") as f:
                #         f.write(op_content)
                #     print(f"[GENERATOR] Persisted: {op_path}")
                # except Exception as e:
                #     print(f"[FAIL] Generator failed to persist {op_path}: {e}")
                # ============================================================
                print(f"[GENERATOR] VFS mode - file stored in state: {op_path}")

                # Keep patch record if needed for logs
                patch = {
                    "op": op_type,
                    "path": op_path,
                    "content": op_content,
                    "language": "json" if op_path.endswith(".json") else ("python" if op_path.endswith(".py") else "javascript"),
                    "description": op_desc
                }
                proposed_patches.append(patch)

        except Exception as e:
            print(f"[ERROR] generating {path}: {e}")

    # --- SAFETY NET: Ensure logic integrity ---
    framework = state.get("framework", "react")
    
    # Determine dependencies based on framework
    base_dependencies = {
        "react": "^18.2.0", 
        "react-dom": "^18.2.0", 
        "react-router-dom": "^6.22.0",
        "framer-motion": "^11.0.0", 
        "lucide-react": "^0.400.0", 
        "clsx": "^2.1.0", 
        "tailwind-merge": "^2.2.0"
    }
    
    base_dev_dependencies = {
        "vite": "^5.0.0", 
        "@vitejs/plugin-react": "^4.2.0",
        "tailwindcss": "^3.4.0", 
        "postcss": "^8.4.0", 
        "autoprefixer": "^10.4.0"
    }
    
    base_scripts = {
        "dev": "vite", 
        "build": "vite build", 
        "preview": "vite preview"
    }
    
    # Add backend dependencies for fullstack
    if framework == "fullstack":
        base_dependencies.update({
            "express": "^4.18.0",
            "cors": "^2.8.5",
            "dotenv": "^16.4.0",
            "@supabase/supabase-js": "^2.39.0"
        })
        base_scripts.update({
            "dev": "npm run dev:frontend",
            "dev:fullstack": "concurrently \"npm run dev:frontend\" \"npm run dev:backend\"",
            "dev:frontend": "cd frontend && vite",
            "dev:backend": "nodemon backend/server.js"
        })
        base_dev_dependencies.update({
            "concurrently": "^8.2.0",
            "nodemon": "^3.0.0"
        })
    
    p_pre = "frontend/" if framework == "fullstack" else ""
    
    required_files = {
        "package.json": {
            "content": json.dumps({
                "name": "vibe-project",
                "version": "1.0.0",
                "type": "module",
                "scripts": base_scripts,
                "dependencies": base_dependencies,
                "devDependencies": base_dev_dependencies
            }, indent=2),
            "description": "Safety Net: Standard package.json"
        },
        f"{p_pre}index.html": {
            "content": '<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8" />\n  <meta name="viewport" content="width=device-width, initial-scale=1.0" />\n  <title>Vibe App</title>\n</head>\n<body class="bg-black text-white">\n  <div id="root"></div>\n  <script type="module" src="./src/index.jsx"></script>\n</body>\n</html>',
            "description": "Safety Net: Standard index.html"
        },
        f"{p_pre}src/index.jsx": {
            "content": "import React from 'react';\nimport ReactDOM from 'react-dom/client';\nimport App from './App.jsx';\nimport './index.css';\n\nReactDOM.createRoot(document.getElementById('root')).render(<App />);",
            "description": "Safety Net: React entry point"
        },
        f"{p_pre}src/App.jsx": {
            "content": "import React from 'react';\nimport { HashRouter as Router, Routes, Route } from 'react-router-dom';\n\nexport default function App() {\n  return (\n    <Router>\n      <div className='min-h-screen bg-black text-white flex items-center justify-center'>\n        <h1 className='text-4xl font-bold'>Senior Vibe App</h1>\n      </div>\n    </Router>\n  );\n}",
            "description": "Safety Net: Minimum App shell"
        },
        f"{p_pre}src/index.css": {
            "content": "@tailwind base;\n@tailwind components;\n@tailwind utilities;\n\n@layer base {\n  @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');\n}\n\nhtml, body { height: 100%; width: 100%; overflow-x: hidden; background: black; font-family: 'Inter', sans-serif; }\n\nbody {\n  @apply antialiased;\n}",
            "description": "Safety Net: Injected Tailwind CSS with Inter font"
        },
        f"{p_pre}postcss.config.js": {
            "content": "export default {\n  plugins: {\n    tailwindcss: {},\n    autoprefixer: {},\n  },\n}",
            "description": "Safety Net: PostCSS Config (ESM)"
        },
        f"{p_pre}tailwind.config.js": {
            "content": "/** @type {import('tailwindcss').Config} */\nexport default {\n  content: [\n    \"./index.html\",\n    \"./src/**/*.{js,ts,jsx,tsx}\",\n  ],\n  theme: {\n    extend: {\n      fontFamily: {\n        sans: ['Inter', 'sans-serif'],\n        inter: ['Inter', 'sans-serif'],\n      },\n    },\n  },\n  plugins: [],\n}",
            "description": "Safety Net: Tailwind Config (ESM) with Inter support"
        },
        f"{p_pre}vite.config.js": {
             "content": f"""import {{ defineConfig }} from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({{
  plugins: [react()],
  base: './',
  build: {{
    outDir: 'dist',
  }},
  server: {{
    host: true,
    strictPort: true,
    port: 5173,
    proxy: {"{ '/api': { target: 'http://localhost:3000', changeOrigin: true } }" if framework == "fullstack" else "undefined"}
  }}
}})""",
             "description": "Safety Net: Vite Config (ESM)"
        }
    }
    
    # Add .env for fullstack apps
    if framework == "fullstack":
        required_files[".env"] = {
            "content": """# Frontend Configuration
VITE_PORT=5173
VITE_API_URL=http://localhost:3000/api

# Backend Configuration  
PORT=3000
NODE_ENV=development

# Supabase Configuration
SUPABASE_URL=https://placeholder-project.supabase.co
SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...

# Database (Optional - if using Supabase Postgres directly)
DATABASE_URL=postgresql://postgres:[password]@db.[project-ref].supabase.co:5432/postgres
""",
            "description": "Safety Net: Environment variables for fullstack app"
        }

    for path, data in required_files.items():
        if path == "package.json":
            # ROBUST MERGE for package.json
            if path in generated_files:
                try:
                    existing = json.loads(generated_files[path]["content"])
                    mandatory = json.loads(data["content"])
                    
                    # Merge scripts
                    existing_scripts = existing.get("scripts", {})
                    existing_scripts.update(mandatory.get("scripts", {}))
                    existing["scripts"] = existing_scripts
                    
                    # Merge dependencies
                    existing_deps = existing.get("dependencies", {})
                    existing_deps.update(mandatory.get("dependencies", {}))
                    existing["dependencies"] = existing_deps
                    
                    # Merge devDependencies
                    existing_dev = existing.get("devDependencies", {})
                    existing_dev.update(mandatory.get("devDependencies", {}))
                    existing["devDependencies"] = existing_dev
                    
                    # Ensure type: module
                    existing["type"] = "module"
                    
                    generated_files[path]["content"] = json.dumps(existing, indent=2)
                    print(f"[GENERATOR] Merged mandatory config into {path}")
                except Exception as e:
                    print(f"[FAIL] Failed to merge package.json: {e}")
            else:
                print(f"[SAFETY NET] Creating missing {path}")
                generated_files[path] = {
                    "content": data["content"],
                    "lastEditedBy": "generator_safetynet"
                }
        elif not any(p == path for p in generated_files.keys()):
            print(f"[SAFETY NET] Injecting missing {path}")
            generated_files[path] = {
                "content": data["content"],
                "lastEditedBy": "generator_safetynet"
            }
            
            # ============================================================
            # OLD CODE (Pre-VFS): Persist safety net files to server disk
            # VFS: No server disk write needed - files sent to client via SSE.
            # ============================================================
            # try:
            #     project_id = state.get("project_id")
            #     full_path = os.path.join("frontend", "p", project_id, path)
            #     os.makedirs(os.path.dirname(full_path), exist_ok=True)
            #     with open(full_path, "w", encoding="utf-8") as f:
            #         f.write(data["content"])
            # except Exception: pass
            # ============================================================
            
            proposed_patches.append({
                "op": "create_file",
                "path": path,
                "content": data["content"],
                "language": "json" if path.endswith(".json") else "javascript" if path.endswith(".jsx") or path.endswith(".js") else "css" if path.endswith(".css") else "html",
                "description": data["description"]
            })

    # Return updated files AND patches
    return {
        "files": generated_files,
        "proposed_patches": proposed_patches,
        "current_step": "generation_complete", 
        "total_tokens": total_gen_tokens,
        "token_usage": {"generator": total_gen_tokens},
        "model_calls": 1
    }
