/**
 * VFS (Virtual File System) Module
 * =================================
 * Replaces server-side file storage with browser-native alternatives:
 *   Layer 1: VFSStore       - IndexedDB for persistent file storage
 *   Layer 2: WebContainerManager - @webcontainer/api (StackBlitz) for npm/dev in browser
 *   Layer 3: VFSCoordinator - Orchestrates SSE -> IndexedDB -> WebContainer flow
 *
 * WebContainer API docs: https://webcontainers.io/api
 * Requires: Cross-Origin-Embedder-Policy: credentialless
 *           Cross-Origin-Opener-Policy: same-origin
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
// Layer 2: WebContainer Manager (StackBlitz @webcontainer/api)
// Docs: https://webcontainers.io/api
// ============================================================

class WebContainerManager {
    constructor() {
        /** @type {import('@webcontainer/api').WebContainer | null} */
        this.instance = null;
        this.devServerUrl = null;
        this.booting = false;
        this.bootPromise = null;
        this.devProcess = null;          // Keep reference to kill on re-run
        this.terminalOutput = [];
        this.onTerminalOutput = null;    // Callback for UI terminal panel
        this._WebContainer = null;       // Cached class reference after import
        this._unsubError = null;         // Cleanup for error listener
        this._unsubServerReady = null;   // Cleanup for server-ready listener
    }

    _log(msg) {
        const entry = `[WebContainer] ${msg}`;
        console.log(entry);
        this.terminalOutput.push(entry);
        if (this.onTerminalOutput) this.onTerminalOutput(entry);
    }

    /**
     * Import the WebContainer API from CDN and boot a single instance.
     * Uses `coep: 'credentialless'` to match our server's COEP header.
     * Ref: https://webcontainers.io/guides/quickstart
     */
    async boot() {
        if (this.instance) return this.instance;
        if (this.bootPromise) return this.bootPromise;

        this.booting = true;
        this.bootPromise = this._doBoot();
        return this.bootPromise;
    }

    async _doBoot() {
        try {
            // 1. Pre-flight: check cross-origin isolation
            if (!window.crossOriginIsolated) {
                throw new Error(
                    'crossOriginIsolated is false. WebContainers require ' +
                    'Cross-Origin-Embedder-Policy: require-corp|credentialless and ' +
                    'Cross-Origin-Opener-Policy: same-origin headers.'
                );
            }

            // 2. Dynamically import the StackBlitz WebContainer API from esm.sh CDN
            this._log('Importing @webcontainer/api from https://esm.sh/@webcontainer/api ...');
            const module = await import(/* webpackIgnore: true */ 'https://esm.sh/@webcontainer/api');
            this._WebContainer = module.WebContainer;
            this._log('Module loaded successfully.');

            // 3. Boot the WebContainer (only one instance allowed per page)
            //    coep: 'credentialless' must match the server COEP header value
            //    Ref: https://webcontainers.io/guides/configuring-headers
            this._log('Booting WebContainer instance...');
            this.instance = await this._WebContainer.boot({
                coep: 'credentialless'
            });
            this._log('WebContainer booted successfully.');

            // 4. Listen for errors from the WebContainer
            this._unsubError = this.instance.on('error', (err) => {
                this._log(`[error event] ${err.message}`);
            });

            return this.instance;
        } catch (error) {
            this._log(`Boot failed: ${error.message}`);
            this.bootPromise = null;
            this.booting = false;
            throw error;
        }
    }

    /**
     * Convert flat files dict to WebContainer FileSystemTree format.
     *
     * Input (agent state format):
     *   { "src/App.jsx": { content: "...", ... }, "package.json": { content: "..." } }
     *
     * Output (WebContainer FileSystemTree):
     *   {
     *     src: { directory: { "App.jsx": { file: { contents: "..." } } } },
     *     "package.json": { file: { contents: "..." } }
     *   }
     *
     * Ref: https://webcontainers.io/guides/working-with-the-file-system
     */
    _filesToTree(files) {
        const tree = {};

        for (const [path, data] of Object.entries(files)) {
            const parts = path.split('/');
            let current = tree;

            // Create intermediate directories
            for (let i = 0; i < parts.length - 1; i++) {
                const dir = parts[i];
                if (!current[dir]) {
                    current[dir] = { directory: {} };
                } else if (!current[dir].directory) {
                    // Was a file, convert to directory (shouldn't happen, but safe)
                    current[dir] = { directory: {} };
                }
                current = current[dir].directory;
            }

            // Set the file
            const filename = parts[parts.length - 1];
            const contents = typeof data === 'string' ? data : (data.content || '');
            current[filename] = {
                file: { contents }
            };
        }

        return tree;
    }

    /**
     * Mount all project files into the WebContainer filesystem.
     * Ref: https://webcontainers.io/guides/working-with-the-file-system
     */
    async mountProject(files) {
        const wc = await this.boot();
        const tree = this._filesToTree(files);
        const fileCount = Object.keys(files).length;
        this._log(`Mounting ${fileCount} files...`);
        await wc.mount(tree);
        this._log(`${fileCount} files mounted successfully.`);
    }

    /**
     * Write a single file into the running WebContainer.
     * Creates parent directories if needed.
     */
    async writeFile(path, content) {
        const wc = await this.boot();
        const parts = path.split('/');
        if (parts.length > 1) {
            const dir = parts.slice(0, -1).join('/');
            await wc.fs.mkdir(dir, { recursive: true }).catch(() => {});
        }
        await wc.fs.writeFile('/' + path, content);
        this._log(`Written: ${path}`);
    }

    /**
     * Run `npm install` inside the WebContainer.
     * Streams output to the terminal panel.
     * Ref: https://webcontainers.io/guides/running-processes
     */
    async installDependencies() {
        const wc = await this.boot();
        this._log('--- npm install ---');

        const installProcess = await wc.spawn('npm', ['install']);

        // Stream stdout to terminal
        installProcess.output.pipeTo(
            new WritableStream({
                write: (chunk) => { this._log(chunk); }
            })
        );

        const exitCode = await installProcess.exit;

        if (exitCode !== 0) {
            throw new Error(`npm install failed with exit code ${exitCode}`);
        }
        this._log('npm install completed successfully.');
        return exitCode;
    }

    /**
     * Start the Vite dev server (`npm run dev`) and wait for it to be ready.
     * Returns the preview URL that can be loaded in an iframe.
     * Ref: https://webcontainers.io/guides/running-processes
     */
    async startDevServer() {
        const wc = await this.boot();

        // Kill previous dev server if running
        if (this.devProcess) {
            this._log('Killing previous dev server...');
            this.devProcess.kill();
            this.devProcess = null;
            this.devServerUrl = null;
        }

        // Clean up previous server-ready listener
        if (this._unsubServerReady) {
            this._unsubServerReady();
            this._unsubServerReady = null;
        }

        this._log('--- npm run dev ---');

        this.devProcess = await wc.spawn('npm', ['run', 'dev']);

        // Stream stdout to terminal AND parse for dev server URL
        let urlFromOutput = null;
        this.devProcess.output.pipeTo(
            new WritableStream({
                write: (chunk) => { 
                    this._log(chunk);
                    
                    // Parse terminal output for dev server URL
                    // Vite outputs: "Local:   http://localhost:5173/"
                    const match = chunk.match(/Local:\s+(http:\/\/localhost:\d+)/);
                    if (match) {
                        urlFromOutput = match[1];
                        this._log(`Detected dev server URL from output: ${urlFromOutput}`);
                    }
                }
            })
        );

        // Wait for server-ready event OR parse URL from terminal output
        return new Promise((resolve, reject) => {
            const timeout = setTimeout(() => {
                // If we detected URL from terminal output, use that
                if (urlFromOutput) {
                    this._log(`Using URL from terminal output: ${urlFromOutput}`);
                    this.devServerUrl = urlFromOutput;
                    resolve(urlFromOutput);
                } else {
                    this._log('Dev server timed out after 30s and no URL detected in output.');
                    reject(new Error('Dev server did not start within 30 seconds.'));
                }
            }, 30000); // Reduced from 120s to 30s

            // Also listen for server-ready event (if it fires)
            this._unsubServerReady = wc.on('server-ready', (port, url) => {
                clearTimeout(timeout);
                this.devServerUrl = url;
                this._log(`Dev server ready on port ${port}: ${url}`);
                resolve(url);
            });

            // Check periodically if we detected URL from output
            const checkInterval = setInterval(() => {
                if (urlFromOutput) {
                    clearTimeout(timeout);
                    clearInterval(checkInterval);
                    this.devServerUrl = urlFromOutput;
                    this._log(`Dev server ready (detected from output): ${urlFromOutput}`);
                    resolve(urlFromOutput);
                }
            }, 1000); // Check every second
        });
    }

    /**
     * Teardown the WebContainer instance and release resources.
     */
    teardown() {
        if (this.devProcess) {
            this.devProcess.kill();
            this.devProcess = null;
        }
        if (this._unsubError) this._unsubError();
        if (this._unsubServerReady) this._unsubServerReady();
        if (this.instance) {
            this.instance.teardown();
            this.instance = null;
        }
        this.bootPromise = null;
        this.booting = false;
        this.devServerUrl = null;
        this._log('WebContainer torn down.');
    }

    getDevServerURL() {
        return this.devServerUrl;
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
        this.webContainerManager = new WebContainerManager();
        this.fileCount = 0;
        this.isCompiling = false;
        this.onFileReceived = null;   // UI callback: (path, agent) => {}
        this.onCompileStart = null;   // UI callback: () => {}
        this.onCompileComplete = null; // UI callback: (url) => {}
        this.onCompileError = null;   // UI callback: (error) => {}
        this.onTerminalOutput = null; // UI callback: (line) => {}
    }

    /**
     * Initialize the VFS system. Call once on page load.
     */
    async init() {
        await this.vfsStore.open();
        console.log('[VFSCoordinator] IndexedDB initialized.');

        // Forward terminal output from WebContainer to UI
        this.webContainerManager.onTerminalOutput = (line) => {
            if (this.onTerminalOutput) this.onTerminalOutput(line);
        };
    }

    /**
     * Called by SSE handler when a "file" event is received.
     * Stores file in IndexedDB and optionally hot-updates the WebContainer.
     */
    async handleFileEvent(projectId, path, content, agent) {
        // 1. Save to IndexedDB
        await this.vfsStore.saveFile(projectId, path, content, { agent });
        this.fileCount++;

        console.log(`[VFS] File received (${this.fileCount}): ${path} [${agent}]`);

        // 2. Notify UI
        if (this.onFileReceived) this.onFileReceived(path, agent);

        // 3. If WebContainer is already running, hot-update the file
        if (this.webContainerManager.instance) {
            try {
                await this.webContainerManager.writeFile(path, content);
            } catch (e) {
                console.warn(`[VFS] Hot-update failed for ${path}:`, e);
            }
        }
    }

    /**
     * Trigger the full WebContainer compilation pipeline:
     *   Load files from IndexedDB -> mount -> npm install -> npm run dev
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

            console.log(`[VFS] Compiling ${fileCount} files...`);

            // 2. Mount files in WebContainer
            await this.webContainerManager.mountProject(files);

            // 3. npm install
            await this.webContainerManager.installDependencies();

            // 4. Start dev server (npm run dev) and wait for URL
            const url = await this.webContainerManager.startDevServer();

            // 5. Notify UI with the preview URL
            if (this.onCompileComplete) this.onCompileComplete(url);

            console.log(`[VFS] Compilation complete. Preview: ${url}`);
        } catch (error) {
            console.error('[VFS] Compilation failed:', error);
            if (this.onCompileError) this.onCompileError(error);
        } finally {
            this.isCompiling = false;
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
     * Get the WebContainer dev server preview URL.
     */
    getPreviewURL() {
        return this.webContainerManager.getDevServerURL();
    }

    /**
     * Get terminal output for build logs display.
     */
    getTerminalOutput() {
        return this.webContainerManager.getTerminalOutput();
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
     * Teardown WebContainer and release resources.
     */
    teardown() {
        this.webContainerManager.teardown();
    }
}


// ============================================================
// Export as global (for use in index.html <script> tags)
// ============================================================
window.VFSStore = VFSStore;
window.WebContainerManager = WebContainerManager;
window.VFSCoordinator = VFSCoordinator;
