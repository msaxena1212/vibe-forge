import React, { useState, useMemo, useRef, useEffect } from "react";

const CopyIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
  </svg>
);

const CheckIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4 text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
  </svg>
);

const ReactIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4 text-cyan-400" viewBox="0 0 24 24" fill="currentColor">
    <path d="M12 10.11c1.03 0 1.87.84 1.87 1.89 0 1-.84 1.85-1.87 1.85S10.13 13 10.13 12c0-1.05.84-1.89 1.87-1.89M7.37 20c.63.38 2.01-.2 3.6-1.7-.52-.59-1.03-1.23-1.51-1.9a22.7 22.7 0 0 1-2.4-.36c-.51 2.14-.32 3.61.31 3.96m.71-5.74l-.29-.51c-.11.29-.22.58-.29.86.27.06.57.11.88.16l-.3-.51m6.54-.76l.81-1.5-.81-1.5c-.3-.53-.62-1-.91-1.47C13.17 9 12.6 9 12 9c-.6 0-1.17 0-1.71.03-.29.47-.61.94-.91 1.47L8.57 12l.81 1.5c.3.53.62 1 .91 1.47.54.03 1.11.03 1.71.03.6 0 1.17 0 1.71-.03.29-.47.61-.94.91-1.47M12 6.78c-.19.22-.39.45-.59.72h1.18c-.2-.27-.4-.5-.59-.72m0 10.44c.19-.22.39-.45.59-.72h-1.18c.2.27.4.5.59.72M16.62 4c-.62-.38-2 .2-3.59 1.7.52.59 1.03 1.23 1.51 1.9.82.08 1.63.2 2.4.36.51-2.14.32-3.61-.32-3.96m-.7 5.74l.29.51c.11-.29.22-.58.29-.86-.27-.06-.57-.11-.88-.16l.3.51m1.45-7.05c1.47.84 1.63 3.05 1.01 5.63 2.54.75 4.37 1.99 4.37 3.68s-1.83 2.93-4.37 3.68c.62 2.58.46 4.79-1.01 5.63-1.46.84-3.45-.12-5.37-1.95-1.92 1.83-3.91 2.79-5.38 1.95-1.46-.84-1.62-3.05-1-5.63-2.54-.75-4.37-1.99-4.37-3.68s1.83-2.93 4.37-3.68c-.62-2.58-.46-4.79 1-5.63 1.47-.84 3.46.12 5.38 1.95 1.92-1.83 3.91-2.79 5.37-1.95M17.08 12c.34.75.64 1.5.89 2.26 2.1-.63 3.28-1.53 3.28-2.26s-1.18-1.63-3.28-2.26c-.25.76-.55 1.51-.89 2.26M6.92 12c-.34-.75-.64-1.5-.89-2.26-2.1.63-3.28 1.53-3.28 2.26s1.18 1.63 3.28 2.26c.25-.76.55-1.51.89-2.26m9 2.26l-.3.51c.31-.05.61-.1.88-.16-.07-.28-.18-.57-.29-.86l-.29.51m-2.89 4.04c1.59 1.5 2.97 2.08 3.59 1.7.64-.35.83-1.82.32-3.96-.77.16-1.58.28-2.4.36-.48.67-.99 1.31-1.51 1.9M8.08 9.74l.3-.51c-.31.05-.61.1-.88.16.07.28.18.57.29.86l.29-.51m2.89-4.04C9.38 4.2 8 3.62 7.37 4c-.63.35-.82 1.82-.31 3.96a22.7 22.7 0 0 1 2.4-.36c.48-.67.99-1.31 1.51-1.9z"/>
  </svg>
);

const FolderIcon = ({ isOpen }) => (
  <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4 text-sky-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    {isOpen ? (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 19a2 2 0 01-2-2V7a2 2 0 012-2h4l2 2h4a2 2 0 012 2v1M5 19h14a2 2 0 002-2v-5a2 2 0 00-2-2H9a2 2 0 00-2 2v5a2 2 0 01-2 2z" />
    ) : (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
    )}
  </svg>
);

const FileIcon = ({ fileName }) => {
  const ext = fileName.split('.').pop();
  
  if (ext === 'jsx' || ext === 'js') {
    return <ReactIcon />;
  }
  if (ext === 'json') {
    return <span className="text-yellow-400 text-xs font-bold">JS</span>;
  }
  if (ext === 'md') {
    return <span className="text-blue-400 text-xs font-bold">MD</span>;
  }
  if (ext === 'html') {
    return <span className="text-orange-400 text-xs font-bold">HT</span>;
  }
  
  return (
    <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
    </svg>
  );
};

const ChevronIcon = ({ isOpen }) => (
  <svg xmlns="http://www.w3.org/2000/svg" className={`w-3 h-3 transition-transform ${isOpen ? 'rotate-90' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" />
  </svg>
);

export function CodeViewer({ code }) {
  const [copied, setCopied] = useState(false);
  const [expandedFolders, setExpandedFolders] = useState({});
  const [selectedFile, setSelectedFile] = useState(null);
  const [sidebarWidth, setSidebarWidth] = useState(250);
  const [isResizing, setIsResizing] = useState(false);
  const editorRef = useRef(null);
  const monacoRef = useRef(null);
  const editorInstanceRef = useRef(null);

  // Parse files from code
  const files = useMemo(() => {
    if (!code) return [];
    
    // If code is already an array of files
    if (Array.isArray(code)) {
      return code;
    }
    
    // Try to parse as JSON
    if (typeof code === 'string') {
      try {
        const parsed = JSON.parse(code);
        // Check if parsed result is already an array (from stringified array)
        if (Array.isArray(parsed)) {
          return parsed;
        }
        // Check if it's an object with a files property
        if (parsed.files && Array.isArray(parsed.files)) {
          return parsed.files;
        }
      } catch (e) {
        // Not JSON, treat as single file
        return [{
          path: 'Component.jsx',
          content: code
        }];
      }
    }
    
    return [];
  }, [code]);

  // Build file tree structure
  const fileTree = useMemo(() => {
    const tree = {};
    
    files.forEach(file => {
      const parts = file.path.split('/');
      let current = tree;
      
      parts.forEach((part, index) => {
        if (index === parts.length - 1) {
          // It's a file
          if (!current.files) current.files = [];
          current.files.push({
            name: part,
            path: file.path,
            content: file.content
          });
        } else {
          // It's a folder
          if (!current.folders) current.folders = {};
          if (!current.folders[part]) {
            current.folders[part] = {};
          }
          current = current.folders[part];
        }
      });
    });
    
    return tree;
  }, [files]);

  // Auto-select first file
  useEffect(() => {
    if (files.length > 0 && !selectedFile) {
      // Try to find Home.jsx first, then App.jsx, then first file
      const homeFile = files.find(f => f.path.includes('Home.jsx'));
      const appFile = files.find(f => f.path.includes('App.jsx'));
      const firstFile = files[0];
      
      setSelectedFile(homeFile || appFile || firstFile);
      
      // Auto-expand folders
      const autoExpand = {};
      files.forEach(file => {
        const parts = file.path.split('/');
        parts.slice(0, -1).forEach(part => {
          autoExpand[part] = true;
        });
      });
      setExpandedFolders(autoExpand);
    }
  }, [files, selectedFile]);

  // Update selectedFile when files change (real-time updates)
  useEffect(() => {
    if (selectedFile && files.length > 0) {
      const updatedFile = files.find(f => f.path === selectedFile.path);
      if (updatedFile && updatedFile.content !== selectedFile.content) {
        setSelectedFile(updatedFile);
      }
    }
  }, [files, selectedFile]);

  // Load Monaco Editor (only once, check if already loaded)
  useEffect(() => {
    // Check if Monaco is already loaded
    if (window.monaco && window.require) {
      // Monaco already loaded, just create editor
      if (editorRef.current && !editorInstanceRef.current) {
        editorInstanceRef.current = window.monaco.editor.create(editorRef.current, {
          value: selectedFile?.content || '',
          language: "javascript",
          theme: "vs-dark",
          automaticLayout: true,
          fontSize: 14,
          minimap: { enabled: false },
          scrollBeyondLastLine: false,
          renderLineHighlight: "all",
          lineNumbers: "on",
          folding: true,
          wordWrap: "on",
          readOnly: false,
          scrollbar: {
            vertical: 'visible',
            horizontal: 'visible',
            useShadows: false,
            verticalScrollbarSize: 10,
            horizontalScrollbarSize: 10
          }
        });
      }
      return;
    }

    // Check if loader script is already in the DOM
    const existingScript = document.querySelector('script[src*="loader.min.js"]');
    if (existingScript) {
      // Script already exists, wait for it to load
      if (existingScript.onload) {
        const originalOnload = existingScript.onload;
        existingScript.onload = () => {
          originalOnload();
          initializeMonaco();
        };
      } else {
        existingScript.addEventListener('load', initializeMonaco);
      }
      return;
    }

    // Create and load script
    const script = document.createElement("script");
    script.src = "https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.45.0/min/vs/loader.min.js";
    script.async = true;
    script.onload = initializeMonaco;
    document.head.appendChild(script);

    function initializeMonaco() {
      if (!window.require) return;
      
      window.require.config({
        paths: {
          vs: "https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.45.0/min/vs",
        },
      });

      window.require(["vs/editor/editor.main"], () => {
        monacoRef.current = window.monaco;

        if (editorRef.current && !editorInstanceRef.current) {
          editorInstanceRef.current = window.monaco.editor.create(editorRef.current, {
            value: selectedFile?.content || '',
            language: "javascript",
            theme: "vs-dark",
            automaticLayout: true,
            fontSize: 14,
            minimap: { enabled: false },
            scrollBeyondLastLine: false,
            renderLineHighlight: "all",
            lineNumbers: "on",
            folding: true,
            wordWrap: "on",
            readOnly: false,
            scrollbar: {
              vertical: 'visible',
              horizontal: 'visible',
              useShadows: false,
              verticalScrollbarSize: 10,
              horizontalScrollbarSize: 10
            }
          });
        }
      });
    }

    return () => {
      if (editorInstanceRef.current) {
        editorInstanceRef.current.dispose();
        editorInstanceRef.current = null;
      }
      // Don't remove the script - it might be used by other components
    };
  }, []);

  // Update editor content when selected file changes or updates
  useEffect(() => {
    if (editorInstanceRef.current && selectedFile) {
      const model = editorInstanceRef.current.getModel();
      if (model) {
        // Find the current file in the files array to get latest content
        const currentFile = files.find(f => f.path === selectedFile.path);
        if (currentFile) {
          const currentContent = currentFile.content || '';
          // Only update if content actually changed (avoid cursor jumps)
          if (model.getValue() !== currentContent) {
            model.setValue(currentContent);
          }
        } else {
          model.setValue(selectedFile.content || '');
        }
      }
    }
  }, [selectedFile, files]);

  const handleMouseDown = (e) => {
    setIsResizing(true);
    e.preventDefault();
  };

  const handleMouseMove = (e) => {
    if (!isResizing) return;
    
    const newWidth = e.clientX;
    if (newWidth >= 150 && newWidth <= 400) {
      setSidebarWidth(newWidth);
    }
  };

  const handleMouseUp = () => {
    setIsResizing(false);
  };

  useEffect(() => {
    if (isResizing) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      return () => {
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);
      };
    }
  }, [isResizing]);

  const toggleFolder = (folderName) => {
    setExpandedFolders((prev) => ({
      ...prev,
      [folderName]: !prev[folderName],
    }));
  };

  const handleCopy = () => {
    if (selectedFile) {
      navigator.clipboard.writeText(selectedFile.content).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      });
    }
  };

  const renderFileTree = (node, path = "", level = 0) => {
    const elements = [];
    
    // Render folders
    if (node.folders) {
      Object.entries(node.folders).forEach(([folderName, folderNode]) => {
        const currentPath = path ? `${path}/${folderName}` : folderName;
        const isExpanded = expandedFolders[folderName];
        
        elements.push(
          <div key={currentPath}>
            <div
              className="flex items-center px-2 py-1.5 hover:bg-white/5 cursor-pointer group rounded"
              style={{ paddingLeft: `${level * 12 + 8}px` }}
              onClick={() => toggleFolder(folderName)}
            >
              <ChevronIcon isOpen={isExpanded} />
              <FolderIcon isOpen={isExpanded} />
              <span className="text-sm text-gray-300 ml-1">{folderName}</span>
            </div>
            {isExpanded && renderFileTree(folderNode, currentPath, level + 1)}
          </div>
        );
      });
    }
    
    // Render files
    if (node.files) {
      node.files.forEach(file => {
        const isSelected = selectedFile?.path === file.path;
        elements.push(
          <div
            key={file.path}
            className={`flex items-center px-2 py-1.5 hover:bg-white/5 cursor-pointer group rounded ${
              isSelected ? 'bg-white/10' : ''
            }`}
            style={{ paddingLeft: `${level * 12 + 20}px` }}
            onClick={() => setSelectedFile(file)}
          >
            <FileIcon fileName={file.name} />
            <span className="text-sm text-gray-300 ml-2">{file.name}</span>
          </div>
        );
      });
    }
    
    return elements;
  };

  if (files.length === 0) {
    return (
      <div className="h-full bg-[#1e1e1e] flex items-center justify-center">
        <p className="text-gray-400">No code to display</p>
      </div>
    );
  }

  return (
    <div className="h-full bg-[#1e1e1e] flex" style={{ userSelect: isResizing ? 'none' : 'auto' }}>
      {/* File Structure Sidebar */}
      <div 
        className="bg-[#252526] border-r border-black/30 flex flex-col flex-shrink-0"
        style={{ width: `${sidebarWidth}px` }}
      >
        <div className="p-3 border-b border-black/30 flex-shrink-0">
          <span className="text-xs font-semibold text-gray-400 uppercase tracking-wide">
            Explorer
          </span>
        </div>
        <div className="flex-grow overflow-y-auto overflow-x-hidden p-2 custom-scrollbar">
          {renderFileTree(fileTree)}
        </div>
      </div>

      {/* Resizer */}
      <div
        className="w-1 bg-black/30 hover:bg-purple-500/50 cursor-col-resize flex-shrink-0 transition-colors"
        onMouseDown={handleMouseDown}
        style={{ cursor: isResizing ? 'col-resize' : 'col-resize' }}
      />

      {/* Monaco Editor */}
      <div className="flex-grow flex flex-col min-w-0">
        {/* Tab Bar */}
        <div className="flex-shrink-0 bg-[#2d2d2d] border-b border-black/30 flex items-center justify-between">
          <div className="flex items-center px-3 py-2 bg-[#1e1e1e] border-r border-black/30">
            <FileIcon fileName={selectedFile?.path || ''} />
            <span className="text-sm text-gray-300 ml-2">{selectedFile?.path || 'No file selected'}</span>
          </div>
          <button
            onClick={handleCopy}
            className="mr-3 p-1.5 bg-gray-700/50 rounded hover:bg-gray-600/50 transition-colors duration-200"
            aria-label="Copy code"
            title="Copy to clipboard"
          >
            {copied ? <CheckIcon /> : <CopyIcon />}
          </button>
        </div>

        {/* Editor Container */}
        <div ref={editorRef} className="flex-grow overflow-hidden" />
      </div>

      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 8px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: rgba(0, 0, 0, 0.2);
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: rgba(255, 255, 255, 0.2);
          border-radius: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: rgba(255, 255, 255, 0.3);
        }
      `}</style>
    </div>
  );
}