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

export class VFSStore {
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

export class SandpackManager {
    constructor() {
        /** @type {import('@codesandbox/sandpack-client').SandpackClient | null} */
        this.client = null;
        this._loadSandpackClient = null; // Cached import
        this.terminalOutput = [];
        this.onTerminalOutput = null;    // Callback for UI terminal panel
        this.onStatusChange = null;      // Callback: (status: string) => void
        this.onErrorDetected = null;     // Callback: (errorMessage: string) => void - for auto-fix
        this._unsubListener = null;      // Unsubscribe from client.listen()
        this._errorDetected = false;     // Flag to prevent duplicate error reports
        
        // Error collection for combining [error] and [console.error]
        this._collectedErrors = {
            actionError: null,      // From msg.type === 'action' && msg.action === 'show-error'
            typeError: null,        // From msg.type === 'error'
            consoleError: null      // From console.error
        };
        this._errorTimeout = null;  // Debounce timeout
    }

    _log(msg) {
        const entry = `[Sandpack] ${msg}`;
        console.log(entry);
        this.terminalOutput.push(entry);
        if (this.onTerminalOutput) this.onTerminalOutput(entry);
        // NOTE: Error detection is handled only in specific Sandpack message handlers
        // (msg.type === 'error', msg.type === 'action' with show-error, console.error)
        // to ensure errors are detected only when they actually appear in the terminal
    }

    /**
     * Check if console.error is a warning (should be ignored)
     */
    _isWarning(errorText) {
        if (!errorText) return false;
        const lowerText = errorText.toLowerCase();
        return (
            lowerText.includes('warning:') ||
            lowerText.includes('react does not recognize') ||
            lowerText.includes('should not be used in production') ||
            lowerText.includes('future flag warning') ||
            lowerText.startsWith('⚠️')
        );
    }

    /**
     * Check if error text is a real error (not a warning)
     */
    _isRealError(errorText) {
        if (!errorText) return false;
        if (this._isWarning(errorText)) return false;
        
        return (
            errorText.includes('Error') ||
            errorText.includes('TypeError') ||
            errorText.includes('SyntaxError') ||
            errorText.includes('ReferenceError') ||
            errorText.includes('ModuleNotFoundError') ||
            errorText.includes('DependencyNotFoundError') ||
            errorText.includes('Cannot find module') ||
            errorText.includes('Could not find module') ||
            errorText.includes('Could not find dependency')
        );
    }

    /**
     * Collect error and schedule sending (with debounce to wait for both)
     */
    _collectError(errorType, errorMessage) {
        // Store the error
        this._collectedErrors[errorType] = errorMessage;
        this._errorDetected = true;
        
        // Clear existing timeout
        if (this._errorTimeout) {
            clearTimeout(this._errorTimeout);
        }
        
        // Wait 800ms to collect both [error] and [console.error]
        // If both arrive, combine them; if only one, send that one
        this._errorTimeout = setTimeout(() => {
            this._sendCollectedError();
        }, 800);
    }

    /**
     * Send collected error(s) to API
     * Combines [error] + [console.error] if both present, otherwise sends whichever is available
     */
    _sendCollectedError() {
        if (!this.onErrorDetected) {
            this._resetErrorCollection();
            return;
        }

        const parts = [];
        
        // Priority 1: actionError (from show-error action) - most common [error] source
        if (this._collectedErrors.actionError) {
            parts.push(this._collectedErrors.actionError);
        }
        
        // Priority 2: typeError (from msg.type === 'error')
        if (this._collectedErrors.typeError) {
            parts.push(this._collectedErrors.typeError);
        }
        
        // Priority 3: consoleError (from console.error) - usually has stack trace
        if (this._collectedErrors.consoleError) {
            parts.push(this._collectedErrors.consoleError);
        }
        
        // Combine all collected errors
        if (parts.length > 0) {
            let combinedError;
            
            if (parts.length === 1) {
                // Only one error available - send it as-is
                combinedError = parts[0];
            } else {
                // Multiple errors - combine with separator
                // Put [error] first, then [console.error] with stack trace
                combinedError = parts.join('\n\n---\n\n');
            }
            
            console.log('[SandpackManager] Sending error to API:', combinedError);
            this.onErrorDetected(combinedError);
        }
        
        // Reset collection
        this._resetErrorCollection();
    }

    /**
     * Reset error collection state
     */
    _resetErrorCollection() {
        this._collectedErrors = {
            actionError: null,
            typeError: null,
            consoleError: null
        };
        if (this._errorTimeout) {
            clearTimeout(this._errorTimeout);
            this._errorTimeout = null;
        }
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

        // Detect if files are under /frontend/ subdirectory
        const hasFrontendDir = Object.keys(files).some(p => 
            p.startsWith('frontend/') || p.startsWith('/frontend/')
        );

        for (const [path, data] of Object.entries(files)) {
            if (skipFiles.has(path)) continue;

            let normalizedPath = path.startsWith('/') ? path : '/' + path;

            // Skip server-side files not under /src/
            if (skipPatterns.some(p => p.test(normalizedPath))) {
                this._log(`Skipping non-client file: ${normalizedPath}`);
                continue;
            }

            // If files are under /frontend/, remap them to root level
            // e.g., /frontend/src/App.jsx -> /src/App.jsx
            if (hasFrontendDir && normalizedPath.startsWith('/frontend/')) {
                normalizedPath = normalizedPath.replace(/^\/frontend\//, '/');
                this._log(`Remapped frontend path: ${path} -> ${normalizedPath}`);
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
            } else {
                // If no entry point found, create a basic one
                this._log('Warning: No entry point found, creating default /src/index.js');
                sandpackFiles['/src/index.js'] = {
                    code: `import React from 'react';\nimport ReactDOM from 'react-dom/client';\n\nconst App = () => <div>No entry point found</div>;\n\nconst root = ReactDOM.createRoot(document.getElementById('root'));\nroot.render(<App />);\n`
                };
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
        // Check for package.json at root or under frontend/
        const raw = files['package.json'] || 
                   files['/package.json'] || 
                   files['frontend/package.json'] ||
                   files['/frontend/package.json'];
        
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
            
            // Remove backend/server dependencies that aren't needed in browser
            delete deps['express'];
            delete deps['nodemon'];
            delete deps['concurrently'];
            delete deps['cors'];
            delete deps['dotenv'];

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
        if (!iframeEl) {
            throw new Error('Cannot create preview: iframe element is null');
        }
        
        // CRITICAL: Remove both srcdoc and src, then set to about:blank
        // This ensures no previous content interferes with Sandpack
        iframeEl.removeAttribute('srcdoc');
        iframeEl.removeAttribute('src');
        iframeEl.src = 'about:blank';
        
        // Wait a brief moment to ensure the iframe is cleared
        await new Promise(resolve => setTimeout(resolve, 50));
        
        // Store reference to iframe for validation
        this._iframeElement = iframeEl;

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
                
                // Log specific status changes
                if (msg.status === 'installing-dependencies') {
                    this._log('[info] Installing npm dependencies... This may take a moment.');
                } else if (msg.status === 'idle') {
                    this._log('[info] Sandpack is ready.');
                }
            } else if (msg.type === 'done') {
                this._log('[done] Bundling complete, preview ready.');
                if (this.onStatusChange) this.onStatusChange('done');
            } else if (msg.type === 'action' && msg.action === 'show-error') {
                const errorMsg = `${msg.title || 'Error'}: ${msg.message || 'Unknown error'}`;
                this._log(`[error] ${errorMsg}`);
                if (this.onStatusChange) this.onStatusChange('error');
                
                // Collect [error] message instead of immediately sending
                if (this.onErrorDetected && !this._errorDetected) {
                    const fullError = msg.message || errorMsg;
                    this._collectError('actionError', fullError);
                }
            } else if (msg.type === 'start') {
                this._log('[start] Bundling started...');
                // Reset error flag and clear collected errors on new bundling start
                this._errorDetected = false;
                this._resetErrorCollection();
            } else if (msg.type === 'console') {
                // Forward console output from the preview
                const logData = msg.log || [];
                logData.forEach(entry => {
                    const logLine = `[console.${entry.method || 'log'}] ${entry.data ? entry.data.join(' ') : ''}`;
                    this._log(logLine);
                    
                    // Handle console.error messages
                    if (entry.method === 'error' && this.onErrorDetected) {
                        let errorText = entry.data ? entry.data.join(' ') : '';
                        
                        // Extract from log line if entry.data is empty
                        if (!errorText || errorText.trim() === '') {
                            const errorMatch = logLine.match(/\[console\.error\](.+)/);
                            if (errorMatch) {
                                errorText = errorMatch[1].trim();
                            }
                        }
                        
                        // Skip warnings - only process real errors
                        if (this._isWarning(errorText)) {
                            return; // Skip this warning
                        }
                        
                        // Only process if it's a real error
                        if (this._isRealError(errorText)) {
                            // Build full error message with stack trace
                            let fullError = errorText;
                            if (entry.stack) {
                                fullError += '\n\nStack trace:\n' + entry.stack;
                            }
                            
                            // Collect [console.error] message
                            // Don't check _errorDetected here - we want to collect even if actionError was already collected
                            this._collectError('consoleError', fullError);
                        }
                    }
                });
            } else if (msg.type === 'error') {
                const errorMsg = msg.error || msg.message || JSON.stringify(msg);
                this._log(`[error] ${errorMsg}`);
                if (this.onStatusChange) this.onStatusChange('error');
                
                // Collect [error] message (from msg.type === 'error')
                if (this.onErrorDetected && !this._errorDetected) {
                    this._collectError('typeError', errorMsg);
                }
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
        
        // Validate that iframe still exists and is connected
        if (!this._iframeElement || !this._iframeElement.isConnected) {
            this._log('Warning: Iframe not connected, preview may not update correctly');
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
        this._iframeElement = null;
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
        this._errorDetected = false; // Reset error flag when clearing
        this._resetErrorCollection(); // Also reset error collection
    }
}


// ============================================================
// Layer 3: VFS Coordinator
// ============================================================

export class VFSCoordinator {
    constructor() {
        this.vfsStore = new VFSStore();
        this.sandpackManager = new SandpackManager();
        this.fileCount = 0;
        this.isCompiling = false;
        this.previewIframe = null;       // Set during init() or later
        this.onFileReceived = null;      // UI callback: (path, agent) => {}
        this.onCompileStart = null;      // UI callback: () => {}
        this.onCompileComplete = null;   // UI callback: () => {}
        this.onCompileError = null;      // UI callback: (error) => {}
        this.onTerminalOutput = null;    // UI callback: (line) => {}
        this.onErrorDetected = null;     // UI callback: (errorMessage: string) => {} - for auto-fix
    }

    /**
     * Initialize the VFS system. Call once on page load.
     * @param {HTMLIFrameElement} previewIframe - The preview iframe element (optional, can be set later)
     */
    async init(previewIframe = null) {
        this.previewIframe = previewIframe;
        await this.vfsStore.open();
        console.log('[VFSCoordinator] IndexedDB initialized.');

        // Forward terminal output from Sandpack to UI
        this.sandpackManager.onTerminalOutput = (line) => {
            if (this.onTerminalOutput) this.onTerminalOutput(line);
        };
        
        // Forward error detection to UI (for auto-fix)
        this.sandpackManager.onErrorDetected = (errorMessage) => {
            if (this.onErrorDetected) this.onErrorDetected(errorMessage);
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

        // Ensure iframe is set
        if (!this.previewIframe) {
            const iframe = document.getElementById('preview-iframe');
            if (iframe) {
                this.previewIframe = iframe;
                console.log('[VFS] Found iframe element');
            } else {
                console.warn('[VFS] Preview iframe not found. Sandpack will not work.');
                // Don't throw error, just log warning
                return;
            }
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

            // 2. Create or update Sandpack preview
            // CRITICAL: Only use updateFiles() if client is active AND iframe is set
            // If iframe wasn't set when client was created, we need to recreate
            const isClientActive = this.sandpackManager.isActive();
            const hasIframe = this.previewIframe !== null;
            
            console.log(`[VFS] Preview decision: clientActive=${isClientActive}, hasIframe=${hasIframe}`);
            
            // Always create new preview if iframe is not set (critical)
            if (!hasIframe) {
                throw new Error('Preview iframe not set. Cannot create Sandpack preview.');
            }
            
            // If client is active and iframe is set, try hot-update
            // But if preview is blank, we should recreate instead
            if (isClientActive && hasIframe) {
                // Hot-update existing preview
                console.log('[VFS] Client active with iframe, hot-updating with new files');
                this.sandpackManager.updateFiles(files);
            } else {
                // Create new preview (first time or client not active)
                // Destroy existing client if it exists but isn't working
                if (isClientActive) {
                    console.log('[VFS] Client exists but iframe not set, destroying and recreating');
                    this.sandpackManager.destroy();
                }
                console.log(`[VFS] Creating new Sandpack preview`);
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
