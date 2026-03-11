/**
 * VFS (Virtual File System) Module
 * =================================
 * Replaces server-side file storage with browser-native alternatives:
 *   Layer 1: VFSStore          - IndexedDB for persistent file storage
 *   Layer 2: SandpackManager   - @codesandbox/sandpack-client for in-browser preview
 *   Layer 3: VFSCoordinator    - Orchestrates SSE -> IndexedDB -> Sandpack flow
 *
 * Sandpack Client docs: https://sandpack.codesandbox.io/docs/advanced-usage/client
 * No special headers required (unlike WebContainers which needed COOP/COEP).
 */

// ============================================================
// Layer 1: IndexedDB VFS Store
// ============================================================

class VFSStore {
    constructor(dbName = 'vibe_vfs', version = 1) {
        this.dbName = dbName;
        this.version = version;
        this.db = null;
    }

    async open() {
        if (this.db) return this.db;

        return new Promise((resolve, reject) => {
            const request = indexedDB.open(this.dbName, this.version);

            request.onupgradeneeded = (event) => {
                const db = event.target.result;
                if (!db.objectStoreNames.contains('files')) {
                    const store = db.createObjectStore('files', { keyPath: 'id' });
                    store.createIndex('projectId', 'projectId', { unique: false });
                    store.createIndex('projectPath', ['projectId', 'path'], { unique: true });
                }
            };

            request.onsuccess = (event) => {
                this.db = event.target.result;
                resolve(this.db);
            };

            request.onerror = (event) => {
                console.error('[VFSStore] IndexedDB open failed:', event.target.error);
                reject(event.target.error);
            };
        });
    }

    async saveFile(projectId, path, content, metadata = {}) {
        const db = await this.open();
        return new Promise((resolve, reject) => {
            const tx = db.transaction('files', 'readwrite');
            const store = tx.objectStore('files');
            const id = `${projectId}/${path}`;

            store.put({
                id,
                projectId,
                path,
                content,
                agent: metadata.agent || 'unknown',
                language: metadata.language || path.split('.').pop(),
                updatedAt: Date.now()
            });

            tx.oncomplete = () => resolve(id);
            tx.onerror = (event) => reject(event.target.error);
        });
    }

    async getFile(projectId, path) {
        const db = await this.open();
        return new Promise((resolve, reject) => {
            const tx = db.transaction('files', 'readonly');
            const store = tx.objectStore('files');
            const id = `${projectId}/${path}`;
            const request = store.get(id);

            request.onsuccess = () => resolve(request.result || null);
            request.onerror = (event) => reject(event.target.error);
        });
    }

    async getAllFiles(projectId) {
        const db = await this.open();
        return new Promise((resolve, reject) => {
            const tx = db.transaction('files', 'readonly');
            const store = tx.objectStore('files');
            const index = store.index('projectId');
            const request = index.getAll(projectId);

            request.onsuccess = () => {
                const files = {};
                for (const record of request.result) {
                    files[record.path] = {
                        content: record.content,
                        language: record.language,
                        lastEditedBy: record.agent
                    };
                }
                resolve(files);
            };
            request.onerror = (event) => reject(event.target.error);
        });
    }

    async deleteFile(projectId, path) {
        const db = await this.open();
        return new Promise((resolve, reject) => {
            const tx = db.transaction('files', 'readwrite');
            const store = tx.objectStore('files');
            const id = `${projectId}/${path}`;
            store.delete(id);

            tx.oncomplete = () => resolve();
            tx.onerror = (event) => reject(event.target.error);
        });
    }

    async deleteProject(projectId) {
        const db = await this.open();
        return new Promise((resolve, reject) => {
            const tx = db.transaction('files', 'readwrite');
            const store = tx.objectStore('files');
            const index = store.index('projectId');
            const request = index.openCursor(projectId);

            request.onsuccess = (event) => {
                const cursor = event.target.result;
                if (cursor) {
                    cursor.delete();
                    cursor.continue();
                }
            };

            tx.oncomplete = () => resolve();
            tx.onerror = (event) => reject(event.target.error);
        });
    }

    async listProjects() {
        const db = await this.open();
        return new Promise((resolve, reject) => {
            const tx = db.transaction('files', 'readonly');
            const store = tx.objectStore('files');
            const index = store.index('projectId');
            const request = index.openKeyCursor(null, 'nextunique');
            const projectIds = [];

            request.onsuccess = (event) => {
                const cursor = event.target.result;
                if (cursor) {
                    projectIds.push(cursor.key);
                    cursor.continue();
                } else {
                    resolve(projectIds);
                }
            };
            request.onerror = (event) => reject(event.target.error);
        });
    }
}


// ============================================================
// Layer 2: Sandpack Manager (@codesandbox/sandpack-client)
// Uses the CodeSandbox bundler to run React projects in-browser.
// No npm install needed — bundling happens instantly in the iframe.
// Docs: https://sandpack.codesandbox.io/docs/advanced-usage/client
// ============================================================

class SandpackManager {
    constructor() {
        /** @type {import('@codesandbox/sandpack-client').SandpackClient | null} */
        this.client = null;
        this._loadSandpackClient = null; // Cached import
        this.terminalOutput = [];
        this.onTerminalOutput = null;    // Callback for UI terminal panel
        this.onStatusChange = null;      // Callback: (status: string) => void
        this._unsubListener = null;      // Unsubscribe from client.listen()
    }

    _log(msg) {
        const entry = `[Sandpack] ${msg}`;
        console.log(entry);
        this.terminalOutput.push(entry);
        if (this.onTerminalOutput) this.onTerminalOutput(entry);
    }

    /**
     * Dynamically import sandpack-client from esm.sh CDN.
     * Only loads once; subsequent calls are no-ops.
     */
    async _ensureLoaded() {
        if (this._loadSandpackClient) return;
        this._log('Loading @codesandbox/sandpack-client from CDN...');
        try {
            const module = await import(/* webpackIgnore: true */ 'https://esm.sh/@codesandbox/sandpack-client');
            this._loadSandpackClient = module.loadSandpackClient;
            this._log('sandpack-client loaded successfully.');
        } catch (e) {
            this._log(`Failed to load sandpack-client: ${e.message}`);
            throw e;
        }
    }

    /**
     * Convert project files from our format to Sandpack format.
     *
     * Input (agent state format):
     *   { "src/App.jsx": { content: "...", ... }, "package.json": { content: "..." } }
     *
     * Output (Sandpack format):
     *   { "/src/App.jsx": { code: "..." }, "/package.json": { code: "..." } }
     *
     * Skips Vite-specific config files that conflict with Sandpack's CRA bundler.
     * Ensures /public/index.html exists for the CRA environment.
     */
    _convertFiles(files) {
        const sandpackFiles = {};

        // Files to skip — Vite/PostCSS configs that conflict with Sandpack's CRA bundler
        const skipFiles = new Set([
            'index.html', '/index.html',           // Vite root HTML (Sandpack uses /public/index.html)
            'vite.config.js', 'vite.config.ts',
            'tailwind.config.js', 'tailwind.config.ts',
            'postcss.config.js', 'postcss.config.cjs', 'postcss.config.mjs'
        ]);

        // Patterns to skip — server-side files and tests that crash the browser bundler
        const skipPatterns = [
            /^\/?services\//,          // Root /services/ dir (server-side code, NOT /src/services/)
            /^\/?server\//,            // Root /server/ dir
            /^\/?backend\//,           // Root /backend/ dir
            /\.(test|spec)\.(js|jsx|ts|tsx)$/,  // Test files
        ];

        for (const [path, data] of Object.entries(files)) {
            if (skipFiles.has(path)) continue;

            const normalizedPath = path.startsWith('/') ? path : '/' + path;

            // Skip server-side files not under /src/
            if (skipPatterns.some(p => p.test(normalizedPath))) {
                this._log(`Skipping non-client file: ${normalizedPath}`);
                continue;
            }

            const content = typeof data === 'string' ? data : (data.content || '');
            sandpackFiles[normalizedPath] = { code: content };
        }

        // Ensure /public/index.html exists (CRA environment requires it)
        if (!sandpackFiles['/public/index.html']) {
            sandpackFiles['/public/index.html'] = {
                code: [
                    '<!DOCTYPE html>',
                    '<html lang="en">',
                    '<head>',
                    '  <meta charset="UTF-8" />',
                    '  <meta name="viewport" content="width=device-width, initial-scale=1.0" />',
                    '  <title>Preview</title>',
                    '</head>',
                    '<body>',
                    '  <div id="root"></div>',
                    '</body>',
                    '</html>'
                ].join('\n')
            };
        }

        // CRITICAL: CRA entry point is ALWAYS /src/index.js.
        // When template:'react' is used, Sandpack merges custom files with
        // template defaults. The template provides its OWN /src/index.js.
        // If we only have /src/index.jsx (different extension = different file),
        // the template's default index.js runs instead of our code → white screen.
        // Fix: ALWAYS create /src/index.js that bridges to the actual entry.
        if (!sandpackFiles['/src/index.js']) {
            if (sandpackFiles['/src/index.jsx']) {
                // Project uses /src/index.jsx (common React pattern)
                sandpackFiles['/src/index.js'] = {
                    code: '// CRA entry bridge → project entry\nimport "./index.jsx";\n'
                };
                this._log('Created bridge /src/index.js -> /src/index.jsx');
            } else if (sandpackFiles['/src/main.jsx']) {
                // Vite convention: src/main.jsx
                sandpackFiles['/src/index.js'] = {
                    code: '// CRA entry bridge → Vite entry\nimport "./main.jsx";\n'
                };
                this._log('Created bridge /src/index.js -> /src/main.jsx');
            } else if (sandpackFiles['/src/main.js']) {
                sandpackFiles['/src/index.js'] = {
                    code: '// CRA entry bridge → Vite entry\nimport "./main.js";\n'
                };
                this._log('Created bridge /src/index.js -> /src/main.js');
            }
        }

        return sandpackFiles;
    }

    /**
     * Extract dependencies from the project's package.json.
     * Always ensures react and react-dom are present.
     * Removes Vite-specific deps that aren't needed in Sandpack.
     */
    _extractDependencies(files) {
        const raw = files['package.json'] || files['/package.json'];
        if (!raw) return { react: '^18.0.0', 'react-dom': '^18.0.0' };

        try {
            const content = typeof raw === 'string' ? raw : (raw.content || raw.code || '');
            const pkg = JSON.parse(content);
            const deps = { ...(pkg.dependencies || {}) };

            // Ensure react and react-dom
            if (!deps['react']) deps['react'] = '^18.0.0';
            if (!deps['react-dom']) deps['react-dom'] = '^18.0.0';

            // Remove Vite-specific deps (Sandpack uses its own CRA bundler)
            delete deps['vite'];
            delete deps['@vitejs/plugin-react'];
            delete deps['@vitejs/plugin-react-swc'];
            delete deps['autoprefixer'];
            delete deps['postcss'];
            delete deps['tailwindcss'];

            return deps;
        } catch (e) {
            this._log(`Failed to parse package.json: ${e.message}`);
            return { react: '^18.0.0', 'react-dom': '^18.0.0' };
        }
    }

    /**
     * Entry point for CRA is always /src/index.js.
     * We guarantee this file exists via _convertFiles() bridge logic.
     */
    _detectEntry(files) {
        return '/src/index.js';
    }

    /**
     * Create a Sandpack preview inside the given iframe element.
     * Destroys any previous client first.
     *
     * @param {HTMLIFrameElement} iframeEl - The iframe to render the preview in
     * @param {Object} files - Project files in our format
     * @returns {Promise<Object>} The Sandpack client instance
     */
    async createPreview(iframeEl, files) {
        await this._ensureLoaded();

        // Destroy previous client if it exists
        if (this.client) {
            this.destroy();
        }

        // CRITICAL: Clear srcdoc before Sandpack takes over.
        // Browsers give srcdoc precedence over src — if srcdoc is set
        // (e.g., from a previous syncPreview "waiting" message), the
        // bundler URL that Sandpack sets via iframe.src will be ignored.
        iframeEl.removeAttribute('srcdoc');
        iframeEl.src = 'about:blank';

        const sandpackFiles = this._convertFiles(files);
        const dependencies = this._extractDependencies(files);
        const entry = this._detectEntry(files);
        const fileCount = Object.keys(sandpackFiles).length;

        this._log(`Creating preview (${fileCount} files, entry: ${entry})`);
        this._log(`Dependencies: ${Object.keys(dependencies).join(', ')}`);
        this._log(`Files: ${Object.keys(sandpackFiles).join(', ')}`);

        this.client = await this._loadSandpackClient(
            iframeEl,
            {
                files: sandpackFiles,
                dependencies,
                entry,
                template: 'react'
            },
            {
                externalResources: ['https://cdn.tailwindcss.com'],
                showErrorScreen: true,
                showLoadingScreen: true,
                showOpenInCodeSandbox: false
            }
        );

        // Listen for ALL bundler messages (verbose for debugging)
        this._unsubListener = this.client.listen((msg) => {
            // Log every message type for debugging
            console.log('[Sandpack msg]', msg.type, msg);

            if (msg.type === 'status') {
                this._log(`[status] ${msg.status}`);
                if (this.onStatusChange) this.onStatusChange(msg.status);
            } else if (msg.type === 'done') {
                this._log('[done] Bundling complete, preview ready.');
                if (this.onStatusChange) this.onStatusChange('done');
            } else if (msg.type === 'action' && msg.action === 'show-error') {
                this._log(`[error] ${msg.title || ''}: ${msg.message || 'Unknown error'}`);
            } else if (msg.type === 'start') {
                this._log('[start] Bundling started...');
            } else if (msg.type === 'console') {
                // Forward console output from the preview
                const logData = msg.log || [];
                logData.forEach(entry => {
                    this._log(`[console.${entry.method || 'log'}] ${entry.data ? entry.data.join(' ') : ''}`);
                });
            }
        });

        this._log('Sandpack client created. Bundling in progress — waiting for "done" event...');
        return this.client;
    }

    /**
     * Hot-update files in the running Sandpack preview.
     * Uses client.updateSandbox() which diffs and only re-bundles changes.
     *
     * @param {Object} files - Full file set in our format
     */
    updateFiles(files) {
        if (!this.client) {
            this._log('No active client. Use createPreview() first.');
            return;
        }

        const sandpackFiles = this._convertFiles(files);
        const dependencies = this._extractDependencies(files);
        const entry = this._detectEntry(files);

        this.client.updateSandbox({
            files: sandpackFiles,
            dependencies,
            entry,
            template: 'react'
        });

        this._log(`Updated ${Object.keys(sandpackFiles).length} files in preview.`);
    }

    /**
     * Destroy the Sandpack client and release resources.
     */
    destroy() {
        if (this._unsubListener) {
            try { this._unsubListener(); } catch (_) {}
            this._unsubListener = null;
        }
        if (this.client) {
            try { this.client.destroy(); } catch (e) {
                console.warn('[SandpackManager] destroy error:', e);
            }
            this.client = null;
        }
        this._log('Client destroyed.');
    }

    /**
     * Check if a Sandpack client is currently active.
     */
    isActive() {
        return this.client !== null;
    }

    getTerminalOutput() {
        return [...this.terminalOutput];
    }

    clearTerminal() {
        this.terminalOutput = [];
    }
}


// ============================================================
// Layer 3: VFS Coordinator
// ============================================================

class VFSCoordinator {
    constructor() {
        this.vfsStore = new VFSStore();
        this.sandpackManager = new SandpackManager();
        this.fileCount = 0;
        this.isCompiling = false;
        this.previewIframe = null;       // Set during init()
        this.onFileReceived = null;      // UI callback: (path, agent) => {}
        this.onCompileStart = null;      // UI callback: () => {}
        this.onCompileComplete = null;   // UI callback: () => {}
        this.onCompileError = null;      // UI callback: (error) => {}
        this.onTerminalOutput = null;    // UI callback: (line) => {}
    }

    /**
     * Initialize the VFS system. Call once on page load.
     * @param {HTMLIFrameElement} previewIframe - The preview iframe element
     */
    async init(previewIframe) {
        this.previewIframe = previewIframe;
        await this.vfsStore.open();
        console.log('[VFSCoordinator] IndexedDB initialized.');

        // Forward terminal output from Sandpack to UI
        this.sandpackManager.onTerminalOutput = (line) => {
            if (this.onTerminalOutput) this.onTerminalOutput(line);
        };

        // Listen for Sandpack bundling completion
        this.sandpackManager.onStatusChange = (status) => {
            if (status === 'done' && this.isCompiling) {
                this.isCompiling = false;
                if (this.onCompileComplete) this.onCompileComplete();
            }
        };
    }

    /**
     * Called by SSE handler when a "file" event is received.
     * Stores file in IndexedDB. Sandpack update happens on compile_signal.
     */
    async handleFileEvent(projectId, path, content, agent) {
        // Save to IndexedDB
        await this.vfsStore.saveFile(projectId, path, content, { agent });
        this.fileCount++;

        console.log(`[VFS] File received (${this.fileCount}): ${path} [${agent}]`);

        // Notify UI
        if (this.onFileReceived) this.onFileReceived(path, agent);
    }

    /**
     * Trigger Sandpack preview creation/update:
     *   Load files from IndexedDB -> create or update Sandpack preview
     * No npm install needed — Sandpack bundles instantly in-browser.
     */
    async handleCompileSignal(projectId) {
        if (this.isCompiling) {
            console.warn('[VFS] Compilation already in progress, skipping.');
            return;
        }

        this.isCompiling = true;
        if (this.onCompileStart) this.onCompileStart();

        try {
            // 1. Load all files from IndexedDB
            const files = await this.vfsStore.getAllFiles(projectId);
            const fileCount = Object.keys(files).length;

            if (fileCount === 0) {
                throw new Error('No files found in IndexedDB for this project.');
            }

            console.log(`[VFS] Starting Sandpack preview with ${fileCount} files...`);

            if (!this.previewIframe) {
                throw new Error('Preview iframe not set. Call init() with iframe element.');
            }

            // 2. Create or update Sandpack preview
            if (this.sandpackManager.isActive()) {
                this.sandpackManager.updateFiles(files);
            } else {
                await this.sandpackManager.createPreview(this.previewIframe, files);
            }

            // Safety timeout: if Sandpack 'done' never fires, mark complete after 60s
            setTimeout(() => {
                if (this.isCompiling) {
                    this.isCompiling = false;
                    console.log('[VFS] Sandpack safety timeout (60s) — marking complete.');
                    if (this.onCompileComplete) this.onCompileComplete();
                }
            }, 60000);

        } catch (error) {
            console.error('[VFS] Compilation failed:', error);
            this.isCompiling = false;
            if (this.onCompileError) this.onCompileError(error);
        }
    }

    /**
     * Load a project from IndexedDB (e.g., on page refresh).
     * Returns files dict in the same format as state["files"].
     */
    async loadProject(projectId) {
        const files = await this.vfsStore.getAllFiles(projectId);
        console.log(`[VFS] Loaded ${Object.keys(files).length} files from IndexedDB for project ${projectId}`);
        return files;
    }

    /**
     * Delete all files for a project from IndexedDB.
     */
    async deleteProject(projectId) {
        await this.vfsStore.deleteProject(projectId);
        console.log(`[VFS] Deleted project ${projectId} from IndexedDB`);
    }

    /**
     * List all project IDs stored in IndexedDB.
     */
    async listProjects() {
        return this.vfsStore.listProjects();
    }

    /**
     * Teardown Sandpack client and release resources.
     */
    teardown() {
        this.sandpackManager.destroy();
        this.isCompiling = false;
    }
}


// ============================================================
// Export as global (for use in index.html <script> tags)
// ============================================================
window.VFSStore = VFSStore;
window.SandpackManager = SandpackManager;
window.VFSCoordinator = VFSCoordinator;
