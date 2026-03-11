import React, { useEffect, useRef, useState } from "react";
import ReactDOM from "react-dom/client";

window.React = React;

// Loader Component - Only re-renders text when statusMessage changes
const PreviewLoader = ({ statusMessage, title = "Updating...", subtitle = "Files are being generated. Preview will appear shortly." }) => {
  return (
    <div className="absolute inset-0 bg-[#0a0a0f] flex items-center justify-center z-10">
      <div className="flex flex-col items-center gap-7">
        {/* Spinner */}
        <div className="relative w-[110px] h-[110px]">
          <div className="absolute inset-0 rounded-full border-8 border-gray-300 border-t-indigo-500 animate-spin"></div>
          <div className="absolute inset-0 flex items-center justify-center">
            <svg 
              viewBox="0 0 24 24" 
              fill="currentColor" 
              className="w-10 h-10 text-indigo-500 animate-pulse"
            >
              <path d="M12.001 4.8c-3.2 0-5.2 1.6-6 4.8 1.2-1.6 2.6-2.2 4.2-1.8.913.228 1.565.89 2.288 1.624C13.666 10.618 15.027 12 18.001 12c3.2 0 5.2-1.6 6-4.8-1.2 1.6-2.6 2.2-4.2 1.8-.913-.228-1.565-.89-2.288-1.624C16.337 6.182 14.976 4.8 12.001 4.8zm-6 7.2c-3.2 0-5.2 1.6-6 4.8 1.2-1.6 2.6-2.2 4.2-1.8.913.228 1.565.89 2.288 1.624 1.177 1.194 2.538 2.576 5.512 2.576 3.2 0 5.2-1.6 6-4.8-1.2 1.6-2.6 2.2-4.2 1.8-.913-.228-1.565-.89-2.288-1.624C10.337 13.382 8.976 12 6.001 12z"></path>
            </svg>
          </div>
        </div>

        {/* Text Content */}
        <div className="text-center">
          <h2 className="text-lg font-semibold text-indigo-300 m-0">{title}</h2>
          <p className="text-sm text-gray-400 mt-2 mb-0">{subtitle}</p>
          {/* Only this text updates when statusMessage changes - no flickering! */}
          {statusMessage && (
            <p className="text-xs text-indigo-400 italic mt-3 mb-0">
              {statusMessage}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

export function CodePreview({ code, vfsCoordinator, isActive = true, statusMessage = '', onPreviewReady }) {
  const previewRef = useRef(null);
  const rootRef = useRef(null);
  const iframeRef = useRef(null);
  const didInitVfsRef = useRef(false);
  const [error, setError] = useState(null);
  const [isSandpackActive, setIsSandpackActive] = useState(false);
  const [isCompiling, setIsCompiling] = useState(false);
  const [previewStatus, setPreviewStatus] = useState('');
  const [showLoader, setShowLoader] = useState(false); // Track if we should show loader

  // Create static iframe (like in test file)
  useEffect(() => {
    if (!previewRef.current) return;

    // Create iframe if it doesn't exist (static, like in HTML)
    if (!iframeRef.current) {
      const iframe = document.createElement('iframe');
      iframe.id = 'preview-iframe';
      iframe.name = 'preview-iframe';
      iframe.className = 'flex-1 w-full border-none bg-white';
      iframe.style.width = '100%';
      iframe.style.height = '100%';
      iframe.style.border = 'none';
      
      previewRef.current.innerHTML = '';
      previewRef.current.appendChild(iframe);
      iframeRef.current = iframe;
    }
  }, [vfsCoordinator]);

  // Initialize VFS with the iframe EXACTLY ONCE (matches test file: await vfsCoordinator.init(previewIframe))
  useEffect(() => {
    if (!vfsCoordinator) return;
    if (!iframeRef.current) return;
    if (didInitVfsRef.current) return;

    didInitVfsRef.current = true;
    vfsCoordinator.previewIframe = iframeRef.current;

    vfsCoordinator.init(iframeRef.current).then(() => {
      console.log('[CodePreview] Iframe initialized with VFS coordinator');
    }).catch(e => {
      didInitVfsRef.current = false;
      console.warn('[CodePreview] VFS init failed:', e);
    });
  }, [vfsCoordinator]);

  // Wire up Sandpack callbacks (exactly like test file)
  useEffect(() => {
    if (!vfsCoordinator) return;

    vfsCoordinator.onCompileStart = () => {
      setIsCompiling(true);
      setIsSandpackActive(false);
      setPreviewStatus('Sandpack: Bundling...');
      setShowLoader(true); // Show loader when compilation starts
      if (onPreviewReady) onPreviewReady(false); // Preview not ready during compilation
    };
    
    vfsCoordinator.onCompileComplete = () => {
      setIsCompiling(false);
      setIsSandpackActive(true);
      setPreviewStatus('Sandpack Preview');
      setShowLoader(false); // Hide loader when compilation completes
      if (onPreviewReady) onPreviewReady(true); // Notify parent that preview is ready
    };
    
    vfsCoordinator.onCompileError = (err) => {
      setIsCompiling(false);
      setIsSandpackActive(false);
      setError(`Compilation error: ${err.message}`);
      setPreviewStatus('Compilation Error');
      setShowLoader(false); // Hide loader on error
      if (onPreviewReady) onPreviewReady(false); // Preview not ready on error
      console.error('[CodePreview] Compile error:', err);
    };
  }, [vfsCoordinator, onPreviewReady]);

  // Check if Sandpack is active
  useEffect(() => {
    if (vfsCoordinator?.sandpackManager) {
      const active = vfsCoordinator.sandpackManager.isActive();
      setIsSandpackActive(active);
      if (active) {
        setPreviewStatus('Sandpack Preview');
        setShowLoader(false); // Hide loader when Sandpack becomes active
        if (onPreviewReady) onPreviewReady(true); // Notify parent that preview is ready
      }
    }
  }, [vfsCoordinator, code, onPreviewReady]);

  // Babel fallback for non-React projects (COMMENTED OUT - not used in test file)
  /* const renderBabelPreview = React.useCallback(() => {
    if (!previewRef.current || !code) return;

    // Create a separate container for Babel rendering
    if (!rootRef.current) {
      let babelContainer = previewRef.current.querySelector('#babel-preview-container');
      if (!babelContainer) {
        babelContainer = document.createElement('div');
        babelContainer.id = 'babel-preview-container';
        babelContainer.className = 'w-full h-full';
        previewRef.current.appendChild(babelContainer);
      }
      rootRef.current = ReactDOM.createRoot(babelContainer);
    }

    let cancelled = false;

    try {
      setError(null);

      let files = [];
      if (Array.isArray(code)) {
        files = code;
      } else if (typeof code === 'string') {
        try {
          const parsed = JSON.parse(code);
          if (Array.isArray(parsed)) {
            files = parsed;
          } else if (parsed.files && Array.isArray(parsed.files)) {
            files = parsed.files;
          } else {
            files = [{ path: 'Component.jsx', content: code }];
          }
        } catch (e) {
          files = [{ path: 'Component.jsx', content: code }];
        }
      }

      let mainFile = files.find(f => f.path.includes('pages/Home.jsx') || f.path.includes('Home.jsx'));
      if (!mainFile) {
        mainFile = files.find(f => f.path.includes('App.jsx'));
      }
      if (!mainFile) {
        mainFile = files.find(f => f.path.endsWith('.jsx') || f.path.endsWith('.js'));
      }
      if (!mainFile) {
        mainFile = files[0];
      }

      if (!mainFile) {
        throw new Error('No component file found');
      }

      let mainComponentCode = mainFile.content;
      let cleanedCode = mainComponentCode
        .replace(/^\s*jsx\s*\n/gm, '')
        .replace(/^\s*jsx\s*\(/gm, '')
        .trim();

      const hasComponentStructure = cleanedCode.includes('function') || cleanedCode.includes('const') || cleanedCode.includes('class') || cleanedCode.includes('export default');
      const isRawReturn = cleanedCode.startsWith('return (') || (cleanedCode.startsWith('(') && cleanedCode.includes('return ('));

      if (isRawReturn && !hasComponentStructure) {
        const jsxMatch = cleanedCode.match(/return\s*\(([\s\S]*)\);?\s*\}?\s*$/);
        let jsxContent = jsxMatch ? jsxMatch[1] : cleanedCode.replace(/^return\s*\(/, '').replace(/\);?\s*\}?\s*$/, '');
        cleanedCode = `
          function GeneratedComponent() {
            const { useState, useEffect } = React;
            return (
              ${jsxContent}
            );
          }
          export default GeneratedComponent;
        `;
      } else if (!cleanedCode.includes('export default') && !cleanedCode.includes('function') && !cleanedCode.includes('const')) {
        cleanedCode = `
          function GeneratedComponent() {
            const { useState, useEffect } = React;
            return (
              ${cleanedCode}
            );
          }
          export default GeneratedComponent;
        `;
      } else if (cleanedCode.includes('function') && !cleanedCode.includes('export default')) {
        const functionMatch = cleanedCode.match(/function\s+(\w+)/);
        const functionName = functionMatch ? functionMatch[1] : 'GeneratedComponent';
        cleanedCode = cleanedCode + `\nexport default ${functionName};`;
      }

      const processedCode = cleanedCode
        .replace(/import\s+React(,\s*\{([^}]+)\})?\s+from\s+['"]react['"];?/g, (match, withHooks, hooks) => {
          if (hooks) return `const { ${hooks.trim()} } = React;`;
          return "";
        })
        .replace(/import\s+.*?from\s+['"]react-router-dom['"];?/g, '')
        .replace(/import\s+.*?from\s+['"]\.\.?\/.*?['"];?/g, '')
        .replace(/import\s+\{[^}]+\}\s+from\s+['"][^'"]+['"];?/g, '');

      let finalCode = processedCode
        .replace(/<Router>/g, '<div>')
        .replace(/<\/Router>/g, '</div>')
        .replace(/<Routes>[\s\S]*?<\/Routes>/g, '<div style={{padding: "2rem", textAlign: "center", color: "#9ca3af"}}><p>Multi-page routing not available in preview.</p></div>')
        .replace(/<Route\s+[^>]*?\/>/g, '')
        .replace(/<Route\s+[^>]*?>/g, '')
        .replace(/<\/Route>/g, '');

      if (window.Babel) {
        const transformed = window.Babel.transform(finalCode, {
          presets: ["react", "typescript"],
          filename: "component.jsx",
        });

        const componentWrapper = `
          (function () {
            let exports = {};
            ${transformed.code.replace(/export\s+default\s+/, "exports.default = ")}
            return exports.default;
          })();
        `;

        const ComponentToRender = eval(componentWrapper);

        if (typeof ComponentToRender !== "function") {
          throw new Error("Export default must be a React component");
        }

        if (!cancelled && rootRef.current) {
          rootRef.current.render(React.createElement(ComponentToRender));
        }
      }
    } catch (e) {
      console.error("Preview error:", e);
      setError(e.message);

      if (rootRef.current) {
        rootRef.current.render(
          React.createElement(
            "div",
            {
              style: {
                color: "#fca5a5",
                padding: "2rem",
                fontFamily: "monospace",
                backgroundColor: "#1e293b",
                borderRadius: "0.5rem",
                margin: "2rem",
              },
            },
            React.createElement("h2", { style: { color: "#ef4444", marginBottom: "1rem" } }, "Preview Error"),
            React.createElement("pre", { style: { whiteSpace: "pre-wrap", fontSize: "0.875rem" } }, e.stack || e.message)
          )
        );
      }
    }
  }, [code]); */

  // syncPreview function (exactly like test file)
  const syncPreview = React.useCallback(() => {
    if (!iframeRef.current) return;

    const frame = iframeRef.current;

    // CRITICAL: If Sandpack is active, it manages the iframe — don't interfere
    // Also clear srcdoc so Sandpack's src takes precedence
    if (vfsCoordinator && vfsCoordinator.sandpackManager && vfsCoordinator.sandpackManager.isActive()) {
      setPreviewStatus('Sandpack Preview');
      setShowLoader(false); // Hide loader when Sandpack is active
      // Ensure srcdoc is cleared so Sandpack's src takes precedence
      frame.removeAttribute('srcdoc');
      if (onPreviewReady) onPreviewReady(true); // Notify parent that Sandpack preview is ready
      return;
    }

    // Sandpack is bundling — show loader overlay (React component, not srcdoc)
    if (vfsCoordinator && vfsCoordinator.isCompiling) {
      setShowLoader(true);
      setPreviewStatus('Sandpack: Bundling...');
      // Clear iframe - loader will overlay it
      frame.removeAttribute('src');
      frame.srcdoc = 'about:blank';
      if (onPreviewReady) onPreviewReady(false); // Preview not ready during compilation
      return;
    }

    if (!code) {
      frame.removeAttribute('src');
      frame.srcdoc = '<div style="font-family: sans-serif; padding: 40px; text-align: center; color: #666;"><h3>New Session</h3><p>Generate a project to see the preview.</p></div>';
      setPreviewStatus('');
      setShowLoader(false);
      if (onPreviewReady) onPreviewReady(false); // No preview available
      return;
    }

    // Parse files
    let files = [];
    if (Array.isArray(code)) {
      files = code;
    } else if (typeof code === 'string') {
      try {
        const parsed = JSON.parse(code);
        if (Array.isArray(parsed)) {
          files = parsed;
        } else if (parsed.files && Array.isArray(parsed.files)) {
          files = parsed.files;
        } else {
          files = [{ path: 'Component.jsx', content: code }];
        }
      } catch (e) {
        files = [{ path: 'Component.jsx', content: code }];
      }
    }

    // CRITICAL: Check for React files FIRST before checking HTML
    // If React files exist, don't render index.html (it contains Vite dev server references)
    const isReact = files.some(f => f.path.includes('package.json')) || files.some(f => f.path.endsWith('.jsx'));
    
    if (isReact) {
      // React project - show loader overlay (React component)
      setShowLoader(true);
      setPreviewStatus('Updating...');
      // Clear iframe - loader will overlay it
      frame.removeAttribute('src');
      frame.srcdoc = 'about:blank';
      if (onPreviewReady) onPreviewReady(false); // Preview not ready yet
      return;
    }

    // Static HTML projects can be rendered inline (only if no React files)
    const htmlFile = files.find(f => f.path === 'index.html' || f.path.endsWith('/index.html'));
    if (htmlFile) {
      frame.removeAttribute('src');
      const content = htmlFile.content;
      frame.srcdoc = content;
      setPreviewStatus('Static HTML Preview');
      setShowLoader(false);
      if (onPreviewReady) onPreviewReady(true); // Notify parent that static HTML preview is ready
      return;
    }
    
    // No preview available (exactly like test file - no Babel fallback)
    frame.removeAttribute('src');
    frame.srcdoc = '<div style="font-family: sans-serif; padding: 40px; text-align: center; color: #666;"><h3>No Preview Available</h3><p>Generate a project first.</p></div>';
    setPreviewStatus('');
    setShowLoader(false);
    if (onPreviewReady) onPreviewReady(false); // No preview available
  }, [vfsCoordinator, code, onPreviewReady]); // Added onPreviewReady to deps

  // Call syncPreview when code, Sandpack status, or tab visibility changes (like test file calls it on tab switch)
  useEffect(() => {
    if (!isActive) return; // Don't sync if tab is not active
    
    // CRITICAL: Don't sync if Sandpack is active - let it manage the iframe
    if (vfsCoordinator?.sandpackManager?.isActive()) {
      return;
    }
    
    // Small delay to ensure iframe is ready
    const timer = setTimeout(() => {
      syncPreview();
    }, 100);
    return () => clearTimeout(timer);
  }, [code, isSandpackActive, isCompiling, vfsCoordinator, syncPreview, isActive]);

  // Explicitly call syncPreview when tab becomes active (like test file's switchTab function)
  useEffect(() => {
    if (isActive && iframeRef.current) {
      // CRITICAL: Don't sync if Sandpack is active - let it manage the iframe
      if (vfsCoordinator?.sandpackManager?.isActive()) {
        return;
      }
      
      // When switching back to preview tab, sync the preview state
      const timer = setTimeout(() => {
        syncPreview();
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [isActive, syncPreview, vfsCoordinator]);

  return (
    <div className="relative w-full h-full flex flex-col">
      {/* Preview container with iframe */}
      <div
        ref={previewRef}
        className="flex-1 w-full relative"
      >
        {/* React Loader Overlay - Only shows when showLoader is true */}
        {showLoader && (
          <PreviewLoader 
            statusMessage={statusMessage}
            title={isCompiling ? "Generating Your Module" : "Updating..."}
            subtitle={isCompiling 
              ? "Go grab a coffee ☕ while we build something amazing for you."
              : "Files are being generated. Preview will appear shortly."
            }
          />
        )}
      </div>

      {/* Status display (like preview-url-display in test file) */}
      {previewStatus && (
        <div className="absolute top-2 right-2 text-xs font-mono text-gray-400 bg-black/70 backdrop-blur-sm px-3 py-1.5 rounded-lg border border-white/10 flex items-center gap-2">
          {previewStatus === 'Updating...' && (
            <div className="w-2 h-2 bg-purple-500 rounded-full animate-pulse"></div>
          )}
          <span>{previewStatus}</span>
        </div>
      )}

      {error && !isSandpackActive && (
        <div className="absolute top-4 right-4 bg-red-900/80 text-red-200 px-4 py-2 rounded-lg text-sm font-mono z-10 max-w-md">
          <span className="font-bold">Error: </span>
          {error}
        </div>
      )}
    </div>
  );
}
