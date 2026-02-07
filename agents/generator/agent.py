from langchain_core.messages import SystemMessage, HumanMessage
from utils.llm import get_llm, extract_tokens
from graph.state import CodebaseState
import json
import os

async def run_generator(state: CodebaseState):
    print("\n=== [GENERATOR STARTING] ===")
    llm = get_llm()
    plan = state.get("plan") or {}
    files_to_create = plan.get("files") or []
    
    generated_files = state.get("files", {}).copy()
    total_tokens = state.get("total_tokens") or 0
    
    # Load prompt
    current_dir = os.path.dirname(os.path.abspath(__file__))
    prompt_path = os.path.join(current_dir, "prompt.md")
    
    with open(prompt_path, "r", encoding="utf-8") as f:
        system_prompt_template = f.read()

    total_gen_tokens = 0
    proposed_patches = []
    
    # Pre-fetch index.html content if it exists (for consistency context)
    reference_context = ""
    
    for file_info in files_to_create:
        path = file_info.get("path")
        description = file_info.get("description")
        
        # SKIP GENERATION IF ALREADY HANDLED BY SPECIALIST
        if path in generated_files and generated_files[path].get("lastEditedBy") in ["backend_architect", "react_specialist"]:
            print(f"Skipping generation for {path} (already handled by {generated_files[path]['lastEditedBy']})")
            continue

        # OPTIMIZATION: SKIP BOILERPLATE (Handled by Safety Net below)
        # This saves 5-7 API hits per project
        boilerplate_files = ["vite.config.js", "tailwind.config.js", "postcss.config.js", "src/index.css", "src/reportWebVitals.js", "jsconfig.json", "tsconfig.json"]
        if path in boilerplate_files:
            print(f"[OPTIMIZATION] Skipping LLM call for boilerplate: {path}. (Handled by Generator Safety Net)")
            continue

        print(f"Generating {path}...")
        # ... rest of the generation logic ...
        history = state.get("messages", [])
        design_tokens = state.get("design_tokens", {})
        mock_data = state.get("mock_data", {})
        copy_data = state.get("copy_data", {})
        generated_images = {img["path"]: img["local_path"] for img in (state.get("images_to_generate") or []) if "local_path" in img}
        
        reasoning = state.get("reasoning", "")
        reasoning = state.get("reasoning", "")
        plan_summary = state.get("plan_summary", "")
        user_intent = state.get("userIntent", "high-end")

        # REACT CONTEXT INJECTION
        current_context = ""
        if "src/App.jsx" in generated_files:
             current_context += f"\n\n[REFERENCE FILE: src/App.jsx]\n{generated_files['src/App.jsx']['content']}\n[END REFERENCE]"
        
        components_created = [k for k in generated_files.keys() if isinstance(k, str) and "components/" in k]
        if components_created:
            current_context += f"\n\n[EXISTING COMPONENTS]: {', '.join(components_created)}"   

        supabase_config = state.get("supabase_config", {})
        mcp_injection = ""
        if supabase_config:
            mcp_injection = f"\n[SUPABASE CREDENTIALS]: {json.dumps(supabase_config)}"

        messages = [
            SystemMessage(content=system_prompt_template)
        ] + history + [
            HumanMessage(content=f"Generate the file: {path}\nDescription: {description}\n\nProject Reasoning: {reasoning}\nTechnical Plan: {plan_summary}\n\nExisting State: {str(generated_files.keys())}\nDesign Tokens: {json.dumps(design_tokens)}\nMock Data: {json.dumps(mock_data)}\nCopy Data: {json.dumps(copy_data)}{mcp_injection}\nAvailable Assets: {json.dumps(generated_images)}{current_context}\n\n[LOGIC INJECTION]: You MUST generate explicitly styled components. Use 'style={{}}' for background-images, gradients, or dynamic values to match the '{user_intent}' vibe. Use Tailwind for structure. DO NOT RETURN PLAIN HTML.")
        ]
            
        try:
            from utils.llm import resilient_call
            response = await resilient_call(llm.ainvoke, messages)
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
            
            from utils.formatter import parse_json_dict
            response_json = parse_json_dict(content) or {}
            operations = response_json.get("operations") or []
            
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
                
                # Normalizing path separator
                clean_path = op_path.replace("\\", "/").strip("/")
                # If it starts with ./ we keep the dot but remove the leading slash/dot combo
                if clean_path.startswith("./"):
                    clean_path = clean_path[2:]
                
                # Root-level preservation logic
                is_root_dir = any(clean_path.startswith(d + "/") for d in ["backend", "services", "prisma", "public"])
                is_root_file = clean_path in root_allowlist or clean_path.startswith(".") or clean_path == "gitignore"
                
                if is_root_dir or is_root_file:
                    pass
                elif not clean_path.startswith("src/"):
                    # Force src/ prefix for everything else (code, styles, etc)
                    print(f"[PATH CORRECTION] Moving {clean_path} to src/{clean_path}")
                    clean_path = f"src/{clean_path}"
                
                op_path = clean_path
                
                # PATH HYGIENE: Sync index.html script tags
                if clean_path == "index.html":
                        import re
                        # Fix: Use relative paths for Vite resolution
                        op_content = re.sub(r'src="/src/index\.jsx"', 'src="./src/index.jsx"', op_content)
                        op_content = re.sub(r'src="src/index\.jsx"', 'src="./src/index.jsx"', op_content)
                
                # ESM SAFETY: Enforce export default for config files in type: module projects
                config_files = ["vite.config.js", "tailwind.config.js", "postcss.config.js"]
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
                
                try:
                    project_id = state.get("project_id")
                    if not project_id:
                            import uuid
                            project_id = str(uuid.uuid4())
                            state["project_id"] = project_id
                            
                    full_path = os.path.join("frontend", "p", project_id, op_path)
                    os.makedirs(os.path.dirname(full_path), exist_ok=True)
                    with open(full_path, "w", encoding="utf-8") as f:
                        f.write(op_content)
                    print(f"[GENERATOR] Persisted: {op_path}")
                except Exception as e:
                    print(f"[FAIL] Generator failed to persist {op_path}: {e}")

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
    # Build Dynamic Package.json based on framework
    framework = state.get("framework", "react")
    dependencies = {
        "react": "^18.2.0", "react-dom": "^18.2.0", "react-router-dom": "^6.22.0",
        "framer-motion": "^11.0.0", "lucide-react": "^0.400.0", "clsx": "^2.1.0", "tailwind-merge": "^2.2.0",
        "web-vitals": "^3.5.0"
    }
    
    # DYNAMIC DEPENDENCY SCANNING: Check all generated files for common backend imports
    backend_packages = {
        "express": ["express"],
        "cors": ["cors"],
        "dotenv": ["dotenv"],
        "mongoose": ["mongoose"],
        "pg": ["pg", "postgres"],
        "axios": ["axios"],
        "jsonwebtoken": ["jsonwebtoken", "jwt"],
        "bcryptjs": ["bcryptjs", "bcrypt"],
        "multer": ["multer"],
        "nodemailer": ["nodemailer"],
        "express-async-handler": ["express-async-handler"],
        "@supabase/supabase-js": ["supabase", "@supabase/supabase-js"],
        "morgan": ["morgan"],
        "cookie-parser": ["cookie-parser"]
    }
    
    for path, data in generated_files.items():
        content = data.get("content", "")
        for pkg, keywords in backend_packages.items():
            if pkg in dependencies: continue
            if any(k in content for k in keywords):
                if f"import" in content and pkg in content:
                    print(f"[DEP SCAN] Detected {pkg} in {path}")
                    dependencies[pkg] = "latest"
                elif f"require" in content and pkg in content:
                    print(f"[DEP SCAN] Detected {pkg} in {path}")
                    dependencies[pkg] = "latest"
    
    if framework == "fullstack":
        dependencies.update({
            "express": "^4.18.2",
            "cors": "^2.8.5",
            "dotenv": "^16.4.0",
            "@supabase/supabase-js": "^2.39.0"
        })

    required_files = {
        "package.json": {
            "content": json.dumps({
                "name": "vibe-project",
                "version": "1.0.0",
                "type": "module",
                "scripts": { 
                    "dev": "vite", 
                    "build": "vite build", 
                    "preview": "vite preview", 
                    "server": "node backend/server.js" 
                },
                "dependencies": dependencies,
                "devDependencies": { 
                    "vite": "^5.0.0", 
                    "@vitejs/plugin-react": "^4.2.1",
                    "tailwindcss": "^3.4.0", 
                    "postcss": "^8.4.0", 
                    "autoprefixer": "^10.4.0" 
                }
            }, indent=2),
            "description": "Safety Net: Standard package.json"
        },
        "index.html": {
            "content": '<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8" />\n  <meta name="viewport" content="width=device-width, initial-scale=1.0" />\n  <title>Vibe App</title>\n</head>\n<body class="bg-black text-white">\n  <div id="root"></div>\n  <script type="module" src="./src/index.jsx"></script>\n</body>\n</html>',
            "description": "Safety Net: Standard index.html"
        },
        "src/index.jsx": {
            "content": "import React from 'react';\nimport ReactDOM from 'react-dom/client';\nimport App from './App.jsx';\nimport './index.css';\n\nReactDOM.createRoot(document.getElementById('root')).render(<App />);",
            "description": "Safety Net: React entry point"
        },
        "src/App.jsx": {
            "content": "import React from 'react';\nimport { HashRouter as Router, Routes, Route } from 'react-router-dom';\n\nexport default function App() {\n  return (\n    <Router>\n      <div className='min-h-screen bg-black text-white flex items-center justify-center'>\n        <h1 className='text-4xl font-bold'>Senior Vibe App</h1>\n      </div>\n    </Router>\n  );\n}",
            "description": "Safety Net: Minimum App shell"
        },
        "src/index.css": {
            "content": "@tailwind base;\n@tailwind components;\n@tailwind utilities;\n\nhtml, body { height: 100%; width: 100%; overflow-x: hidden; background: black; }",
            "description": "Safety Net: Injected Tailwind CSS"
        },
        "postcss.config.js": {
            "content": "export default {\n  plugins: {\n    tailwindcss: {},\n    autoprefixer: {},\n  },\n}",
            "description": "Safety Net: PostCSS Config (ESM)"
        },
        "tailwind.config.js": {
            "content": "/** @type {import('tailwindcss').Config} */\nexport default {\n  content: [\n    \"./index.html\",\n    \"./src/**/*.{js,ts,jsx,tsx}\",\n  ],\n  theme: {\n    extend: {},\n  },\n  plugins: [],\n}",
            "description": "Safety Net: Tailwind Config (ESM)"
        },
        "vite.config.js": {
             "content": "import { defineConfig } from 'vite'\nimport react from '@vitejs/plugin-react'\n\n// https://vitejs.dev/config/\nexport default defineConfig({\n  plugins: [react()],\n  base: './',\n  build: {\n    outDir: 'dist',\n  },\n  server: {\n    host: true,\n    strictPort: true,\n  }\n})",
             "description": "Safety Net: Vite Config (ESM)"
        },
        "src/reportWebVitals.js": {
            "content": "const reportWebVitals = onPerfEntry => {\n  if (onPerfEntry && onPerfEntry instanceof Function) {\n    import('web-vitals').then(({ getCLS, getFID, getFCP, getLCP, getTTFB }) => {\n      getCLS(onPerfEntry);\n      getFID(onPerfEntry);\n      getFCP(onPerfEntry);\n      getLCP(onPerfEntry);\n      getTTFB(onPerfEntry);\n    });\n  }\n};\nexport default reportWebVitals;",
            "description": "Safety Net: Web Vitals boilerplate"
        },
        "src/components/Skeleton.jsx": {
            "content": "import React from 'react';\n\nexport default function Skeleton({ className }) {\n  return (\n    <div className={`animate-pulse bg-zinc-800 rounded ${className}`}></div>\n  );\n}",
            "description": "Safety Net: UI Skeleton component"
        },
        "src/components/Layout.jsx": {
            "content": "import React from 'react';\n\nexport default function Layout({ children }) {\n  return (\n    <div className=\"min-h-screen bg-black text-white\">\n      <main>{children}</main>\n    </div>\n  );\n}",
            "description": "Safety Net: Basic Layout component"
        }
    }

    for path, data in required_files.items():
        if not any(p == path for p in generated_files.keys()):
            print(f"[SAFETY NET] Injecting missing {path}")
            
            # Update State
            generated_files[path] = {
                "content": data["content"],
                "lastEditedBy": "generator_safetynet"
            }
            
            # Persist
            try:
                project_id = state.get("project_id")
                full_path = os.path.join("frontend", "p", project_id, path)
                os.makedirs(os.path.dirname(full_path), exist_ok=True)
                with open(full_path, "w", encoding="utf-8") as f:
                    f.write(data["content"])
            except Exception: pass
            
            proposed_patches.append({
                "op": "create_file",
                "path": path,
                "content": data["content"],
                "language": "json" if path.endswith(".json") else "javascript" if path.endswith(".jsx") or path.endswith(".js") else "css" if path.endswith(".css") else "html",
                "description": data["description"]
            })

    # --- GLOBAL DEPENDENCY SYNC (Recursive) ---
    packages_found = [p for p in generated_files.keys() if p.endswith("package.json")]
    for pkg_path in packages_found:
        try:
            pkg_data = json.loads(generated_files[pkg_path]["content"])
            # Sync dependencies
            current_deps = pkg_data.get("dependencies", {})
            
            # If root package.json or has express/concurrently, it's likely the backend/orchestrator
            if pkg_path == "package.json" or "express" in current_deps or "concurrently" in current_deps:
                 for pkg, ver in dependencies.items():
                    if pkg not in current_deps:
                        current_deps[pkg] = ver
            
            # If it has react, it's the frontend
            if "react" in current_deps:
                 current_dev = pkg_data.get("devDependencies", {})
                 current_dev.update({
                    "vite": "^5.0.0", 
                    "@vitejs/plugin-react": "^4.2.1",
                    "tailwindcss": "^3.4.0", 
                    "postcss": "^8.4.0", 
                    "autoprefixer": "^10.4.0" 
                 })
                 pkg_data["devDependencies"] = current_dev

            pkg_data["dependencies"] = current_deps
            generated_files[pkg_path]["content"] = json.dumps(pkg_data, indent=2)
            print(f"[DEP SYNC] {pkg_path} updated with dynamic dependencies.")
        except Exception as e:
            print(f"[WARN] Failed to sync deps into {pkg_path}: {e}")

    # --- COMMIT FAILSAFE: Final disk sync ---
    project_id = state.get("project_id")
    if project_id:
        processed_count = 0
        for path, data in generated_files.items():
            try:
                full_path = os.path.join("frontend", "p", project_id, path)
                os.makedirs(os.path.dirname(full_path), exist_ok=True)
                with open(full_path, "w", encoding="utf-8") as f:
                    f.write(data["content"])
                processed_count += 1
            except Exception: pass
        print(f"[COMMIT-FAILSAFE] {processed_count} files persisted to {project_id}")

    # Return updated files AND patches
    return {
        "files": generated_files or {},
        "proposed_patches": proposed_patches or [],
        "current_step": "generation_complete", 
        "total_tokens": total_gen_tokens or 0,
        "token_usage": {"generator": total_gen_tokens or 0},
        "model_calls": 1
    }
