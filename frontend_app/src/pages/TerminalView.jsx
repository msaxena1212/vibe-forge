import React, { useEffect, useRef, useState } from 'react';

export function TerminalView({ vfsCoordinator, terminalOutput = [], setTerminalOutput }) {
  const [output, setOutput] = useState(terminalOutput);
  const terminalRef = useRef(null);

  // Sync with parent state if provided
  useEffect(() => {
    if (terminalOutput && terminalOutput.length > 0) {
      setOutput(terminalOutput);
    }
  }, [terminalOutput]);

  useEffect(() => {
    if (!vfsCoordinator) return;

    // Get initial output from Sandpack
    if (vfsCoordinator.sandpackManager) {
      const initialOutput = vfsCoordinator.sandpackManager.getTerminalOutput();
      if (initialOutput && initialOutput.length > 0) {
        setOutput(initialOutput);
        if (setTerminalOutput) {
          setTerminalOutput(initialOutput);
        }
      }
    }

    // Listen for new output
    const handler = (line) => {
      setOutput(prev => {
        const newOutput = [...prev, line];
        if (setTerminalOutput) {
          setTerminalOutput(newOutput);
        }
        return newOutput;
      });
    };
    
    vfsCoordinator.onTerminalOutput = handler;

    return () => {
      if (vfsCoordinator) {
        vfsCoordinator.onTerminalOutput = null;
      }
    };
  }, [vfsCoordinator, setTerminalOutput]);

  useEffect(() => {
    if (terminalRef.current) {
      terminalRef.current.scrollTop = terminalRef.current.scrollHeight;
    }
  }, [output]);

  const clearTerminal = () => {
    setOutput([]);
    if (setTerminalOutput) {
      setTerminalOutput([]);
    }
    if (vfsCoordinator?.sandpackManager) {
      vfsCoordinator.sandpackManager.clearTerminal();
    }
  };

  return (
    <div className="h-full flex flex-col bg-black/90">
      {/* Terminal Header */}
      <div className="flex items-center justify-between border-b border-white/10 p-3 bg-black/50">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-green-500"></div>
          <span className="text-xs font-bold text-gray-400 uppercase tracking-widest">
            Sandpack Terminal
          </span>
        </div>
        <button
          onClick={clearTerminal}
          className="text-xs text-gray-500 hover:text-gray-300 transition-colors px-2 py-1 rounded hover:bg-white/10"
        >
          Clear
        </button>
      </div>

      {/* Terminal Content */}
      <div
        ref={terminalRef}
        className="flex-1 overflow-auto p-4 text-green-400 font-mono text-xs leading-relaxed"
      >
        {output.length === 0 ? (
          <div className="text-gray-500">No terminal output yet...</div>
        ) : (
          output.map((line, idx) => (
            <div key={idx} className="whitespace-pre-wrap mb-1">
              {line}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
