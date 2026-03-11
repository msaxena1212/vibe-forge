import React, { useState, useCallback, useEffect, useRef } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { PromptControls } from "./PromptControls";
import { CodePreview } from "./CodePreview";
import { CodeViewer } from "./CodeViewer";
import { Header } from "./components/Header";
import generation from "../assets/generation.mp4";
import PayloadData from "../contexts/data.json"
import { downloadProject } from "../utils/downloadProject";
import {
  MagicWandIcon,
  CodeIcon,
  EyeIcon,
  ExpandIcon,
  CollapseIcon,
  ShareIcon,
  HistoryIcon,
  SparklesIcon,
  ExternalLinkIcon,
  GenerationIcon,
} from "../pages/components/Icons";
import { HistoryPanel } from "./HistoryPanel";
import {
  GENERATE,
  HISTORY_LIST,
  HISTORY_CREATE,
  deleteHistory,
  AI_LIST_PROJECTS,
  AI_GET_HISTORY_IDS,
  AI_LIST_PROJECTS_BY_IDS,
  AI_GET_PROJECT_FILES,
  AI_GET_PROJECT_MESSAGES,
  AI_STREAM_ACTION,
} from "../services/LoginService";
import { ChatPanel } from "./ChatPanel";
import { VFSCoordinator } from "../services/vfs";
import { TerminalView } from "./TerminalView";


export default function App() {
  const location = useLocation();
  const navigate = useNavigate();
  const { projectId: urlProjectId } = useParams();
  const lastLoadedHistoryIdRef = useRef(null);
  const previousProjectIdRef = useRef(null); 
  const [prompt, setPrompt] = useState("");
  const [generatedCode, setGeneratedCode] = useState([]);
  const [aiMessage, setAiMessage] = useState("");
  const [conversationId, setConversationId] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState("preview");
  const [activeLeftTab, setActiveLeftTab] = useState("create");
  const [isExpanded, setIsExpanded] = useState(false);
  const [history, setHistory] = useState([]);
  const [currentHistoryId, setCurrentHistoryId] = useState(null);
  const [leftPanelWidth, setLeftPanelWidth] = useState(50);
  const [isResizing, setIsResizing] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [shareLink, setShareLink] = useState("");
  const [shareLoading, setShareLoading] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [chatMessages, setChatMessages] = useState([]);
  const [vfsCoordinator, setVfsCoordinator] = useState(null);
  const vfsCoordinatorRef = useRef(null);
  const [currentFiles, setCurrentFiles] = useState({});
  const [terminalOutput, setTerminalOutput] = useState([]);
  const [statusMessage, setStatusMessage] = useState('');
  const [filePaths, setFilePaths] = useState([]);
  const [isPreviewReady, setIsPreviewReady] = useState(false);
  const [reasoningMessage, setReasoningMessage] = useState(""); 
  const [plannerReasoningMessage, setPlannerReasoningMessage] = useState("");

  const handleProjectIdChange = useCallback(async (newProjectId) => {
    if (!newProjectId) return;
    
    // Only call HISTORY_CREATE if this is a new project_id (different from previous)
    if (previousProjectIdRef.current !== newProjectId) {
      previousProjectIdRef.current = newProjectId;
      
      try {
        await HISTORY_CREATE({
          project_id: newProjectId
        });
        console.log(`[HISTORY_CREATE] Called for new project_id: ${newProjectId}`);
      } catch (err) {
        console.error("[HISTORY_CREATE] Failed to create history:", err);
      }
    }
  }, []);


  const loadProjectData = useCallback(async (projectId) => {
    try {
      setError(null);
      setIsLoading(true);

      // Step 1: Clear IndexedDB to prevent overpopulation
      if (vfsCoordinator) {
        try {
          // Clear ALL files from IndexedDB (clean slate)
          if (currentHistoryId && currentHistoryId !== projectId) {
            await vfsCoordinator.deleteProject(currentHistoryId);
            console.log(`[VFS] Cleared IndexedDB for previous project: ${currentHistoryId}`);
          }
          // Teardown Sandpack client for clean project switch
          vfsCoordinator.teardown();
          console.log('[VFS] Torn down Sandpack for clean project switch');
        } catch (e) {
          console.warn('[VFS] IndexedDB/Sandpack cleanup failed:', e);
        }
      }

      // Step 2: Fetch project metadata from Supabase (like test file)
      const projects = await AI_LIST_PROJECTS_BY_IDS([projectId]);
      let projectData = null;
      if (projects && Array.isArray(projects)) {
        projectData = projects.find(p => p.id === projectId);
      }

      if (!projectData) {
        throw new Error(`Project ${projectId} not found in /api/v1/projects`);
      }

      if (projectData) {
        setPrompt(projectData.user_intent || "");
        setCurrentHistoryId(projectId);
        setConversationId(projectId);
        // Call HISTORY_CREATE when loading a project (if it's a new project_id)
        handleProjectIdChange(projectId);

        // Step 3: Fetch code files from ChromaDB via API
        let chromaFiles = {};
        try {
          const filesData = await AI_GET_PROJECT_FILES(projectId);
          chromaFiles = (filesData && filesData.files) || {};
          console.log(
            `[ChromaDB] Loaded ${Object.keys(chromaFiles).length} files from ChromaDB`
          );
        } catch (e) {
          console.warn('[ChromaDB] File fetch failed, trying IndexedDB:', e);
          // Fallback to IndexedDB
          if (vfsCoordinator) {
            try {
              const vfsFiles = await vfsCoordinator.loadProject(projectId);
              if (vfsFiles && Object.keys(vfsFiles).length > 0) {
                chromaFiles = vfsFiles;
                console.log(`[VFS] Loaded ${Object.keys(chromaFiles).length} files from IndexedDB`);
              }
            } catch (e2) {
              console.warn('[VFS] IndexedDB load failed:', e2);
            }
          }
        }

        // Update state with files
        setCurrentFiles(chromaFiles);
        const filesArray = Object.entries(chromaFiles).map(([path, file]) => ({
          path,
          content: typeof file === 'string' ? file : (file.content || "")
        }));
        setGeneratedCode(filesArray);

        // Step 4: Populate IndexedDB with ChromaDB files (like test file)
        if (vfsCoordinator && Object.keys(chromaFiles).length > 0) {
          try {
            for (const [path, fileData] of Object.entries(chromaFiles)) {
              const content = typeof fileData === 'string' ? fileData : (fileData.content || '');
              const agent = (fileData && fileData.lastEditedBy) || 'loaded';
              await vfsCoordinator.vfsStore.saveFile(projectId, path, content, { agent });
            }
            console.log(`[VFS] Populated IndexedDB with ${Object.keys(chromaFiles).length} files`);
          } catch (e) {
            console.warn('[VFS] IndexedDB populate failed:', e);
          }
        }

        // Step 5: Load chat history
        try {
          const messages = await AI_GET_PROJECT_MESSAGES(projectId);
          if (messages && Array.isArray(messages) && messages.length > 0) {
            setChatMessages(
              messages.map((msg) => ({
                role: msg.role,
                content: msg.content,
                timestamp: new Date(msg.timestamp || msg.created_at),
              }))
            );
            console.log(`[Chat] Loaded ${messages.length} messages from DB`);
          } else {
            // Fallback: reconstruct from project metadata
            setChatMessages([
              {
                role: "user",
                content: projectData.user_intent || "",
                timestamp: new Date(projectData.created_at || Date.now()),
              },
              {
                role: "assistant",
                content: "Project loaded. You can continue our conversation here.",
                timestamp: new Date(projectData.created_at || Date.now()),
              },
            ]);
          }
        } catch (e) {
          console.warn('[Chat] Load failed, using fallback:', e);
          setChatMessages([
            {
              role: "user",
              content: projectData.user_intent || "",
              timestamp: new Date(projectData.created_at || Date.now())
            },
            {
              role: "assistant",
              content: "Project loaded. You can continue our conversation here.",
              timestamp: new Date(projectData.created_at || Date.now())
            }
          ]);
        }

        // Step 6: Trigger Sandpack preview if React project
        const hasPackageJson = chromaFiles['package.json'] || 
                              Object.keys(chromaFiles).some(p => p.includes('package.json'));
        
        if (hasPackageJson && vfsCoordinator && !vfsCoordinator.isCompiling) {
          console.log('[loadProject] Triggering Sandpack preview for loaded project');
          setTimeout(() => {
            vfsCoordinator.handleCompileSignal(projectId).catch(e => {
              console.error('[loadProject] Compile failed:', e);
            });
          }, 500);
          setActiveTab('terminal');
        } else if (Object.keys(chromaFiles).some(p => p.endsWith('.html'))) {
          setActiveTab('preview');
        } else {
          setActiveTab('code');
        }

        setActiveLeftTab("create");
      }
    } catch (err) {
      setError(
        err?.response?.data?.message ||
        err.message ||
        "Failed to load project"
      );
    } finally {
      setIsLoading(false);
      setStatusMessage('');
      setFilePaths([]);
      setReasoningMessage('');
    }
  }, [vfsCoordinator, currentHistoryId, handleProjectIdChange, navigate]);

  useEffect(() => {
    // Wait for vfsCoordinator to be ready
    if (!vfsCoordinator) return;
    
    // If there's a projectId in URL and it's different from current, load it
    if (urlProjectId && urlProjectId !== currentHistoryId && urlProjectId !== lastLoadedHistoryIdRef.current) {
      lastLoadedHistoryIdRef.current = urlProjectId;
      setActiveLeftTab("create");
      
      // Use loadProjectData to load the project
      loadProjectData(urlProjectId);
    }
    // If no projectId in URL but we have a currentHistoryId, navigate to it (sync URL with state)
    else if (!urlProjectId && currentHistoryId) {
      navigate(`/app/${currentHistoryId}`, { replace: true });
    }
  }, [urlProjectId, vfsCoordinator, currentHistoryId, navigate, loadProjectData]);


  // Initialize VFS Coordinator on mount (like test file)
  useEffect(() => {
    let coordinator = null;
    
    async function initVFS() {
      try {
        coordinator = new VFSCoordinator();

        // CRITICAL: Set ref immediately so streaming can write files to IndexedDB even before React re-renders.
        vfsCoordinatorRef.current = coordinator;
        
        // Wire up UI callbacks (exactly like test file)
        coordinator.onFileReceived = (path, agent) => {
          console.log(`[VFS] File received: ${path} (${agent})`);
        };
        
        coordinator.onCompileStart = () => {
          console.log('[VFS] Compilation started');
        };
        
        coordinator.onCompileComplete = () => {
          console.log('[VFS] Compilation complete');
        };
        
        coordinator.onCompileError = (error) => {
          console.error('[VFS] Compilation error:', error);
        };
        
        coordinator.onTerminalOutput = (line) => {
          console.log('[VFS Terminal]', line);
          setTerminalOutput(prev => [...prev, line]);
        };
        
        setVfsCoordinator(coordinator);
        console.log('[App] VFS Coordinator initialized');
      } catch (err) {
        console.warn('[App] VFS initialization failed:', err);
        // VFS is optional, so we don't block the app if it fails
      }
    }
    initVFS();

    // Cleanup on unmount
    return () => {
      if (coordinator) {
        coordinator.teardown();
      }
      if (vfsCoordinatorRef.current === coordinator) {
        vfsCoordinatorRef.current = null;
      }
    };
  }, []);

  const fetchHistory = useCallback(async () => {
    try {
      setError(null);

      // First, get history IDs from historyget API
      const historyIdsResponse = await AI_GET_HISTORY_IDS();
      const historyIds = historyIdsResponse?.id || [];

      if (!historyIds || historyIds.length === 0) {
        setHistory([]);
        return;
      }

      // Then, get projects by posting the IDs array
      const projects = await AI_LIST_PROJECTS_BY_IDS(historyIds);
      setHistory(
        (projects || []).map((item) => ({
          history_id: item.id,
          prompt: item.user_intent,
          code: "", // Files loaded separately from ChromaDB
          framework: item.framework,
          tokens: item.total_tokens,
          createdAt: item.created_at,
        }))
      );
    } catch (err) {
      setError(
        err?.response?.data?.message ||
        err.message ||
        "Failed to fetch history"
      );
    }
  }, []);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  const handleMouseDown = useCallback((e) => {
    setIsResizing(true);
    e.preventDefault();
  }, []);

  const handleMouseMove = useCallback(
    (e) => {
      if (!isResizing) return;

      const container = document.getElementById("main-container");
      if (!container) return;

      const rect = container.getBoundingClientRect();
      const newLeftWidth =
        ((e.clientX - rect.left) / rect.width) * 100;

      if (newLeftWidth > 50) return;

      const clampedWidth = Math.max(newLeftWidth, 20);
      setLeftPanelWidth(clampedWidth);
    },
    [isResizing]
  );

  const handleMouseUp = useCallback(() => {
    setIsResizing(false);
  }, []);

  useEffect(() => {
    if (isResizing) {
      document.addEventListener("mousemove", handleMouseMove);
      document.addEventListener("mouseup", handleMouseUp);
      return () => {
        document.removeEventListener("mousemove", handleMouseMove);
        document.removeEventListener("mouseup", handleMouseUp);
      };
    }
  }, [isResizing, handleMouseMove, handleMouseUp]);

  const handleGenerate = useCallback(async (newPrompt) => {
    if (!newPrompt) {
      setError("Please enter a description for the component you want to create.");
      return;
    }

    // Add user message to chat history immediately
    setChatMessages((prev) => [
      ...prev,
      { role: "user", content: newPrompt, timestamp: new Date() },
    ]);

    setIsLoading(true);
    setError(null);
    setPrompt(newPrompt);
    setAiMessage(""); // Clear previous message
    setReasoningMessage(""); // Clear previous reasoning
    setPlannerReasoningMessage(""); // Clear previous planner reasoning

    try {
      const userStr = localStorage.getItem("user");
      const user = userStr ? JSON.parse(userStr) : null;
      const email = user?.email || "";


      // In handleGenerate, before building actionPayload
        const projectId = conversationId || crypto.randomUUID();

        // Then set it immediately so stop can use it
        if (!conversationId) {
          setConversationId(projectId);
          setCurrentHistoryId(projectId);
        }

        const actionPayload = {
          query: newPrompt,
          project_id: projectId,  // always has a UUID now
          files: Object.keys(currentFiles || {}),
          user_email: email,
        };

      // Use streaming helper function
      const responseBody = await AI_STREAM_ACTION(actionPayload);
      const reader = responseBody.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop(); // Keep the last incomplete line

        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const data = JSON.parse(line);

            const chunkProjectId =
              data.project_id ||
              data.projectId ||
              data["project id"] ||
              (data.data && (data.data.project_id || data.data.projectId));

            if (chunkProjectId) {
              // Update conversationId if it's different or doesn't exist
              if (chunkProjectId !== conversationId) {
                setConversationId(chunkProjectId);
                setCurrentHistoryId(chunkProjectId);
                // Call HISTORY_CREATE when a new project_id is detected
                handleProjectIdChange(chunkProjectId);
                // Navigate to project URL
                navigate(`/app/${chunkProjectId}`, { replace: false });
              }
            }

            if (data.type === "status") {
              setAiMessage((prev) => prev + `\n> [!NOTE]\n> **Status**: ${data.content}\n`);
              setStatusMessage(data.content); // Update status for CodePreview loader
            } else if (data.type === "reasoning") {
              // Keep existing reasoning bubble behavior
              setReasoningMessage(data.content);

              // Additionally, if this is planner reasoning, surface it in a separate approval bubble
              if (data.agent === "planner") {
                setPlannerReasoningMessage(data.content);
              }
            } else if (data.type === "file" || data.type === "file_update") {
              setFilePaths(prev => {
  if (prev.includes(data.path)) return prev; // avoid duplicates
  return [...prev, data.path];
});
              // Store file in IndexedDB via VFS (like test file)
              const projectId = chunkProjectId || conversationId || data.project_id;
              const path = data.path || data.file?.path || (typeof data.file === "string" ? undefined : data.file?.path);
              const content =
                data.content ??
                data.file?.content ??
                (typeof data.file === "string" ? data.file : undefined);
              const agent = data.agent || 'unknown';
              const vfs = vfsCoordinatorRef.current;

              // Debug log to see what we're getting
              if (!vfs) {
                console.warn("[stream:file] vfsCoordinator not available", { projectId, path, hasContent: typeof content === "string" });
              } else if (!projectId) {
                console.warn("[stream:file] Missing projectId", { path, hasContent: typeof content === "string", chunkProjectId, conversationId, dataProjectId: data.project_id });
              } else if (!path) {
                console.warn("[stream:file] Missing path", { projectId, hasContent: typeof content === "string", data });
              } else if (typeof content !== "string") {
                console.warn("[stream:file] Content is not a string", { projectId, path, contentType: typeof content, content });
              } else {
                // All checks passed, save the file
                vfs.handleFileEvent(projectId, path, content, agent).catch(e => {
                  console.warn('[VFS] Failed to store file:', e);
                });
              }

              // Match test file structure: { content, language, lastEditedBy }
              setCurrentFiles(prev => {
                const newFiles = { ...prev };
                if (!newFiles[path]) {
                  newFiles[path] = { 
                    content: '', 
                    language: path.split('.').pop(), 
                    lastEditedBy: agent 
                  };
                }
                newFiles[path].content = typeof content === "string" ? content : "";
                newFiles[path].lastEditedBy = agent;
                return newFiles;
              });

              // Update generatedCode array for UI
              setGeneratedCode(prev => {
                const existing = prev.find(f => f.path === path);
                if (existing) {
                  return prev.map(f => 
                    f.path === path ? { path, content: typeof content === "string" ? content : "" } : f
                  );
                }
                return [...prev, { path, content: typeof content === "string" ? content : "" }];
              });
            } else if (data.type === "compile_signal") {
              // Handle compile_signal (like test file)
              const vfs = vfsCoordinatorRef.current;
              if (vfs) {
                const projectId = chunkProjectId || conversationId;
                
                // Ensure iframe is set before compilation
                if (!vfs.previewIframe) {
                  const iframe = document.getElementById('preview-iframe');
                  if (iframe) {
                    vfs.previewIframe = iframe;
                    console.log('[App] Found iframe element for Sandpack');
                  } else {
                    console.warn('[App] Iframe not found, Sandpack preview may not work');
                  }
                }
                
                // Hot-update if active AND iframe is set (like test file)
                if (vfs.sandpackManager?.isActive() && 
                    vfs.previewIframe && 
                    currentFiles && 
                    Object.keys(currentFiles).length > 0) {
                  console.log('[App] Hot-updating Sandpack with in-memory files');
                  vfs.sandpackManager.updateFiles(currentFiles);
                  setTerminalOutput(prev => [...prev, '[compile] Hot-update sent to Sandpack.']);
                } else {
                  // Fresh compilation - ensure iframe is set
                  if (!vfs.previewIframe) {
                    console.warn('[App] No iframe set, cannot create Sandpack preview');
                  } else {
                    vfs.handleCompileSignal(projectId).catch(e => {
                      console.error('[App] Compilation error:', e);
                    });
                  }
                }
                
                // Auto-switch to terminal tab
                setActiveTab('terminal');
              }
            } else if (data.type === "description") {
              setAiMessage(data.content);
            } else if (data.type === "result") {
              const result = data.data;
              const newConversationId = data.project_id || result.project_id;
              const assistantResponse = result.assistant_response || "Generation complete!";
              const vfs = vfsCoordinatorRef.current;

              if (newConversationId) {
                setConversationId(newConversationId);
                setCurrentHistoryId(newConversationId);
                // Call HISTORY_CREATE when a new project_id is detected
                handleProjectIdChange(newConversationId);
                // Navigate to project URL
                navigate(`/app/${newConversationId}`, { replace: false });
              }

              // Update currentFiles object (like test file)
              const files = result.files || {};
              setCurrentFiles(files);

              // Convert files to array format for UI
              const filesArray = Object.entries(files).map(([path, file]) => ({
                path,
                content: typeof file === 'string' ? file : (file.content || "")
              }));

              setGeneratedCode(filesArray);
              setAiMessage(assistantResponse);
              setActiveTab("preview");

              // Store all files in IndexedDB via VFS, then trigger Sandpack (like test file)
              if (vfs && newConversationId && files) {
                const filePromises = [];
                
                // Store all files in parallel
                Object.entries(files).forEach(([path, file]) => {
                  const content = typeof file === 'string' ? file : (file.content || '');
                  const agent = file.lastEditedBy || file.agent || 'unknown';
                  
                  if (content) {
                    filePromises.push(
                      vfs.handleFileEvent(newConversationId, path, content, agent)
                        .catch(e => {
                          console.warn(`[VFS] Failed to store file ${path}:`, e);
                        })
                    );
                  }
                });

                // After all files are stored, trigger Sandpack if it's a React project (like test file)
                Promise.all(filePromises)
                  .then(() => {
                    console.log('[App] All files stored in IndexedDB');
                    
                    // Ensure iframe is set before compilation
                    if (!vfs.previewIframe) {
                      const iframe = document.getElementById('preview-iframe');
                      if (iframe) {
                        vfs.previewIframe = iframe;
                        console.log('[App] Found iframe element for Sandpack');
                      }
                    }
                    
                    // Check if it's a React project (has package.json)
                    const hasPackageJson = files['package.json'] || 
                                         Object.keys(files).some(f => f.includes('package.json'));
                    
                    if (hasPackageJson && vfs && !vfs.isCompiling) {
                      console.log('[App] React project detected, triggering Sandpack compilation...');
                      
                      // Ensure iframe is available
                      if (!vfs.previewIframe) {
                        console.warn('[App] Iframe not set, cannot create Sandpack preview. Waiting for iframe...');
                        // Wait a bit for iframe to be created by CodePreview
                        setTimeout(() => {
                          const iframe = document.getElementById('preview-iframe');
                          if (iframe) {
                            vfs.previewIframe = iframe;
                            vfs.handleCompileSignal(newConversationId)
                              .then(() => {
                                console.log('[App] Sandpack compilation complete');
                              })
                              .catch(e => {
                                console.error('[App] Sandpack compilation failed:', e);
                              });
                          } else {
                            console.error('[App] Iframe still not found after delay');
                          }
                        }, 1000);
                      } else {
                        // Small delay to ensure IndexedDB is ready
                        setTimeout(() => {
                          vfs.handleCompileSignal(newConversationId)
                            .then(() => {
                              console.log('[App] Sandpack compilation complete');
                            })
                            .catch(e => {
                              console.error('[App] Sandpack compilation failed:', e);
                            });
                        }, 500);
                      }
                      setActiveTab('terminal');
                    } else if (Object.keys(files).some(p => p.endsWith('.html'))) {
                      // Static HTML preview
                      setActiveTab('preview');
                    }
                  })
                  .catch(e => {
                    console.warn('[App] Failed to store some files:', e);
                  });
              }

              setChatMessages((prev) => [
                ...prev,
                {
                  role: "assistant",
                  content: assistantResponse,
                  timestamp: new Date(),
                },
              ]);
            } else if (data.type === "chat") {
              const chatResponse = data.response;
              const newConversationId = data.project_id;
              
              // Set conversationId if project_id is present (like test file)
              if (newConversationId) {
                // Update if it's different or doesn't exist
                if (newConversationId !== conversationId) {
                  setConversationId(newConversationId);
                  setCurrentHistoryId(newConversationId);
                  console.log(`[App] Saved project_id from chat: ${newConversationId}`);
                  // Call HISTORY_CREATE when a new project_id is detected
                  handleProjectIdChange(newConversationId);
                  // Navigate to project URL
                  navigate(`/app/${newConversationId}`, { replace: false });
                }
              }
              
              setAiMessage(chatResponse);
              setChatMessages((prev) => [
                ...prev,
                {
                  role: "assistant",
                  content: chatResponse,
                  timestamp: new Date(),
                },
              ]);
            } else if (data.type === "error") {
              setError(data.content);
              setChatMessages((prev) => [
                ...prev,
                { role: "assistant", content: `Error: ${data.content}`, timestamp: new Date() },
              ]);
            }
          } catch (e) {
            console.error("Error parsing NDJSON line:", e);
          }
        }
      }
    } catch (err) {
      const errorMsg = err.message || "An unknown error occurred.";
      setError(errorMsg);
      setChatMessages((prev) => [
        ...prev,
        { role: "assistant", content: errorMsg, timestamp: new Date() },
      ]);
    } finally {
      setIsLoading(false);
      setStatusMessage(''); // Clear status message when generation completes
      setFilePaths([]);
      setReasoningMessage('');
    }
  }, [conversationId, currentHistoryId, vfsCoordinator, currentFiles, handleProjectIdChange, navigate]);

  // Set up auto-fix error callback (after handleGenerate is defined)
  // Auto-fix: When error is detected in terminal, automatically call generate API
  useEffect(() => {
    if (!vfsCoordinator) return;
    
    // Auto-fix: When error is detected, automatically call generate API
    vfsCoordinator.onErrorDetected = (errorMessage) => {
      console.log('[App] Error detected in Sandpack terminal, triggering auto-fix...', errorMessage);
      
      // Format error message for the API
      const errorPrompt = `Fix the following error in the codebase:\n\n${errorMessage}\n\nPlease resolve this error and ensure all imports and file paths are correct.`;
      
      // Automatically trigger generate with error message
      // Small delay to avoid race conditions
      setTimeout(() => {
        handleGenerate(errorPrompt);
      }, 1000);
    };
    
    return () => {
      if (vfsCoordinator) {
        vfsCoordinator.onErrorDetected = null;
      }
    };
  }, [vfsCoordinator, handleGenerate]);

 

  const handleSave = async () => {
    if (!generatedCode || currentHistoryId) return currentHistoryId;

    const newId = crypto.randomUUID();

    setHistory((prev) => [
      {
        history_id: newId,
        prompt,
        code: generatedCode,
        createdAt: new Date().toISOString(),
      },
      ...prev,
    ]);

    setCurrentHistoryId(newId);
    setConversationId(newId);
    // Call HISTORY_CREATE when a new project_id is set
    handleProjectIdChange(newId);
    // Navigate to project URL
    navigate(`/app/${newId}`, { replace: true });

    return newId;
  };

  const handleLoad = async (item) => {
    const projectId = item.history_id || item.id;
    if (!projectId) return;
    
    // Navigate to the project URL - the URL-based loading will handle everything
    navigate(`/app/${projectId}`, { replace: true });
  };

  const handleShare = async () => {
    try {
      let id = currentHistoryId;

      if (!id) {
        id = await handleSave();
      }

      const url = `${window.location.origin}/share/${id}`;

      setShareLink(url);
      setShowShareModal(true);
      setShareCopied(false);
    } catch (err) {
      console.error(err);
      setError("Unable to share right now");
    }
  };

  const handleOpenInNewTab = async () => {
    if (!generatedCode || generatedCode.length === 0) {
      setError('No files to preview');
      return;
    }

    const iframe = document.getElementById('preview-iframe');
    if (!iframe) {
      setError('Preview iframe not found');
      return;
    }

    // Check if Sandpack is active
    const isSandpackActive = vfsCoordinator?.sandpackManager?.isActive();
    
    // Path A: Static HTML preview (if Sandpack is not active and iframe has srcdoc)
    if (!isSandpackActive && iframe.srcdoc) {
      const blob = new Blob([iframe.srcdoc], { type: 'text/html' });
      const url = URL.createObjectURL(blob);
      const win = window.open(url, '_blank');
      if (!win) {
        URL.revokeObjectURL(url);
        setError('Pop-up blocked. Please allow pop-ups for this site.');
        return;
      }
      // Revoke blob URL after 30 seconds
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      return;
    }

    // Path B: Sandpack (React) preview
    const sm = vfsCoordinator?.sandpackManager;
    if (!sm) {
      setError('Preview engine is not ready yet. Please try again.');
      return;
    }

    // Convert currentFiles to Sandpack format
    // currentFiles is in object format: { path: { content, ... } }
    const sandpackFiles = sm._convertFiles(currentFiles);
    const deps = sm._extractDependencies(currentFiles);
    
    // Escape HTML entities to prevent XSS
    const filesJson = JSON.stringify(sandpackFiles).replace(/</g, '\\u003c');
    const depsJson = JSON.stringify(deps).replace(/</g, '\\u003c');

    // Build the module code that will boot Sandpack in the new tab
    const moduleCode = [
      "import { loadSandpackClient } from 'https://esm.sh/@codesandbox/sandpack-client';",
      '(async function () {',
      '  const loading = document.getElementById("loading");',
      '  const frame = document.getElementById("preview");',
      '  try {',
      '    const files = ' + filesJson + ';',
      '    const dependencies = ' + depsJson + ';',
      '    loading.style.display = "none";',
      '    frame.style.display = "block";',
      '    await loadSandpackClient(',
      '      frame,',
      '      { files, dependencies, entry: "/src/index.js", template: "react" },',
      '      { externalResources: ["https://cdn.tailwindcss.com"], showOpenInCodeSandbox: false, showErrorScreen: true, showLoadingScreen: true }',
      '    );',
      '  } catch (e) {',
      '    loading.innerHTML = "<p style=\\"color:#ef4444;font-family:system-ui,sans-serif\\">Failed to load preview: " + (e && e.message ? e.message : e) + "</p>";',
      '  }',
      '})();'
    ].join('\n');

    // Create blob URLs for the script and HTML page
    const scriptBlob = new Blob([moduleCode], { type: 'text/javascript' });
    const scriptUrl = URL.createObjectURL(scriptBlob);

    const html = [
      '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">',
      '<title>Preview</title>',
      '<style>',
      '*{margin:0;padding:0;box-sizing:border-box}',
      'html,body{width:100%;height:100%;overflow:hidden;background:#0a0a0f}',
      'iframe{width:100%;height:100%;border:none;display:none}',
      '#loading{display:flex;align-items:center;justify-content:center;height:100vh;font-family:system-ui,sans-serif;color:#818cf8;flex-direction:column;gap:16px}',
      '.spinner{width:40px;height:40px;border:3px solid rgba(99,102,241,.3);border-top-color:#6366f1;border-radius:50%;animation:spin 1s linear infinite}',
      '@keyframes spin{to{transform:rotate(360deg)}}',
      '</style></head><body>',
      '<div id="loading"><div class="spinner"></div><p>Loading full-screen preview...</p></div>',
      '<iframe id="preview"></iframe>',
      '<scr' + 'ipt type="module" src="' + scriptUrl + '"></scr' + 'ipt>',
      '</body></html>'
    ].join('');

    const pageBlob = new Blob([html], { type: 'text/html' });
    const pageUrl = URL.createObjectURL(pageBlob);
    
    const win = window.open(pageUrl, '_blank');
    if (!win) {
      URL.revokeObjectURL(scriptUrl);
      URL.revokeObjectURL(pageUrl);
      setError('Pop-up blocked. Please allow pop-ups for this site.');
      return;
    }

    // Revoke blob URLs after the new tab has loaded (60 seconds should be enough)
    setTimeout(() => {
      URL.revokeObjectURL(scriptUrl);
      URL.revokeObjectURL(pageUrl);
    }, 60000);
  };

  const handleDownloadProject = useCallback(async () => {
    try {
      await downloadProject(generatedCode, {
        prompt,
        historyId: currentHistoryId,
      });
    } catch (err) {
      console.error("Failed to download project:", err);
      setError(err.message || "Failed to download project");
    }
  }, [generatedCode, prompt, currentHistoryId]);

  const handleDelete = async (historyId) => {
    try {
      await deleteHistory(historyId);

      setHistory((prev) =>
        prev.filter((item) => item.history_id !== historyId)
      );

      if (currentHistoryId === historyId) {
        handleNewConversation();
      }
    } catch (err) {
      console.error(err);
      setError("Failed to delete history item");
    }
  };

  // Handler to start a new conversation (like test file's createNewChat)
  const handleNewConversation = () => {
    // Clear IndexedDB and Sandpack for current project before resetting
    if (vfsCoordinator) {
      (async () => {
        try {
          if (currentHistoryId) {
            await vfsCoordinator.deleteProject(currentHistoryId);
            console.log(`[VFS] Cleared IndexedDB for project: ${currentHistoryId}`);
          }
          vfsCoordinator.teardown();
        } catch (e) {
          console.warn('[VFS] Cleanup failed:', e);
        }
      })();
    }
    
    // Reset previous project_id reference so next project will trigger HISTORY_CREATE
    previousProjectIdRef.current = null;
    setConversationId(null);
    setGeneratedCode([]); // Array format
    setCurrentFiles({});
    setAiMessage("");
    setChatMessages([]);
    setCurrentHistoryId(null);
    setIsPreviewReady(false); // Reset preview ready state
    setPrompt("");
    setError(null);
    setTerminalOutput([]);
    setIsLoading(false); // Ensure loading is reset
    
    // Navigate to /app (no projectId) for new conversation
    navigate("/app", { replace: true });
  };

  useEffect(() => {
    const pendingPrompt = localStorage.getItem("pendingPrompt");

    if (pendingPrompt) {
      setPrompt(pendingPrompt);
      handleGenerate(pendingPrompt);
      localStorage.removeItem("pendingPrompt");
    }
  }, [handleGenerate]);

  const welcomeContent = (
    <div className="flex flex-col items-center justify-center h-full text-center p-8">
      <div className="absolute inset-0 overflow-hidden pointer-events-none opacity-30">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-purple-500 rounded-full mix-blend-multiply filter blur-3xl animate-blob"></div>
        <div className="absolute top-1/3 right-1/4 w-96 h-96 bg-pink-500 rounded-full mix-blend-multiply filter blur-3xl animate-blob animation-delay-2000"></div>
        <div className="absolute bottom-1/4 left-1/3 w-96 h-96 bg-blue-500 rounded-full mix-blend-multiply filter blur-3xl animate-blob animation-delay-4000"></div>
      </div>

      <div className="relative z-10">

        <div className="relative mb-8 flex justify-center ">
          <MagicWandIcon className="w-20 h-20 text-white" />
        </div>

        <h2 className="text-4xl font-bold bg-gradient-to-r from-purple-400 via-pink-400 to-purple-400 bg-clip-text text-transparent mb-4">
          Welcome to ZYNO-Genie
        </h2>

        <p className="text-gray-400 text-lg max-w-xl mb-8">
          Describe the React component you want to build, and watch the magic happen.
          Your generated component will appear here instantly.
        </p>

        <div className="grid grid-cols-3 gap-4 max-w-2xl">
          <div className="bg-white/5 backdrop-blur-sm border border-white/10 rounded-lg p-4">
            <SparklesIcon className="w-8 h-8 text-purple-400 mb-2 mx-auto" />
            <p className="text-sm text-gray-300 font-medium mb-1">AI-Powered</p>
            <p className="text-xs text-gray-500">Advanced generation</p>
          </div>

          <div className="bg-white/5 backdrop-blur-sm border border-white/10 rounded-lg p-4">
            <CodeIcon className="w-8 h-8 text-pink-400 mb-2 mx-auto" />
            <p className="text-sm text-gray-300 font-medium mb-1">Clean Code</p>
            <p className="text-xs text-gray-500">Production ready</p>
          </div>

          <div className="bg-white/5 backdrop-blur-sm border border-white/10 rounded-lg p-4">
            <EyeIcon className="w-8 h-8 text-blue-400 mb-2 mx-auto" />
            <p className="text-sm text-gray-300 font-medium mb-1">Live Preview</p>
            <p className="text-xs text-gray-500">Instant feedback</p>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 text-white flex flex-col font-sans">
      <Header />
      <main
        id="main-container"
        className="flex-grow flex gap-0 p-4 lg:p-6 h-[calc(100vh-80px)]"
        style={{ cursor: isResizing ? "col-resize" : "default" }}
      >
        {/* Left Panel */}
        <div
          className={`flex-col bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl overflow-hidden ${isExpanded ? "hidden" : "flex"
            }`}
          style={{ width: isExpanded ? "0%" : `${leftPanelWidth}%` }}
        >
          <div className="flex border-b border-white/10 bg-white/5 p-3">
            <TabButton
              label="Create"
              icon={<SparklesIcon className="w-5 h-5" />}
              isActive={activeLeftTab === "create"}
              onClick={() => setActiveLeftTab("create")}
            />

            {/* New Conversation Button */}
            <button
              onClick={handleNewConversation}
              className="ml-auto flex items-center space-x-2 px-3 py-2 text-xs rounded-lg font-medium transition-all bg-white/10 text-gray-300 hover:bg-white/20 hover:text-white"
              title="Start new conversation"
            >
              <span>+ New</span>
            </button>
          </div>
          <div className="flex-grow overflow-y-auto">
            {activeLeftTab === "create" && (
              <ChatPanel
                messages={chatMessages}
                onSendMessage={handleGenerate}
                isLoading={isLoading}
                statusMessage={statusMessage}
                conversationId={conversationId}
                filePaths={filePaths}
                reasoning={reasoningMessage}
                plannerReasoning={plannerReasoningMessage}
              />
            )}

            {activeLeftTab === "history" && (
              <HistoryPanel
                history={history}
                onLoad={handleLoad}
                onDelete={handleDelete}
              />
            )}
          </div>
        </div>

        {/* Resizer */}
        {!isExpanded && (
          <div
            className="relative flex items-center justify-center w-4 cursor-col-resize group"
            onMouseDown={handleMouseDown}
          >
            <div className="absolute inset-y-0 w-1 bg-white/10 group-hover:bg-purple-500/50 transition-colors rounded-full" />
            <div className="absolute w-1 h-12 bg-purple-500 opacity-0 group-hover:opacity-100 transition-opacity rounded-full" />
          </div>
        )}

        {/* Right Panel */}
        <div
          className="flex flex-col bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl overflow-hidden"
          style={{ width: isExpanded ? "100%" : `calc(${100 - leftPanelWidth}% - 1rem)` }}
        >
          <div className="flex items-center justify-between border-b border-white/10 p-3 bg-white/5">
            <div className="flex items-center space-x-1">

              <TabButton
                label="Preview"
                icon={<EyeIcon className="w-5 h-5" />}
                isActive={activeTab === "preview"}
                onClick={() => setActiveTab("preview")}
              />

              <TabButton
                label="Code"
                icon={<CodeIcon className="w-5 h-5" />}
                isActive={activeTab === "code"}
                onClick={() => setActiveTab("code")}
              />

              <TabButton
                label="Terminal"
                icon={
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 9l3 3-3 3m5 0h3M5 20h14a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                }
                isActive={activeTab === "terminal"}
                onClick={() => setActiveTab("terminal")}
              />
            </div>

            <div className="flex items-center space-x-2">
              <button
                onClick={handleDownloadProject}
                disabled={!generatedCode || shareLoading}
                className={`flex items-center space-x-2 px-4 py-2 text-sm rounded-lg font-medium transition-all ${generatedCode
                  ? "bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white shadow-lg hover:shadow-purple-500/50"
                  : "bg-gray-700/30 text-gray-500 cursor-not-allowed"
                  }`}
                title="Download project as ZIP"
              >
                <svg
                  className="w-5 h-5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M16 12l-4 4m0 0l-4-4m4 4V4"
                  />
                </svg>
              </button>
              <button
                onClick={handleOpenInNewTab}
                disabled={!isPreviewReady || shareLoading}
                className={`flex items-center space-x-2 px-4 py-2 text-sm rounded-lg font-medium transition-all ${
                  isPreviewReady
                    ? "bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white shadow-lg hover:shadow-purple-500/50"
                    : "bg-gray-700/30 text-gray-500 cursor-not-allowed"
                }`}
                title="Open preview in new tab"
              >
                <ExternalLinkIcon className="w-5 h-5" />
              </button>

              <button
                onClick={handleShare}
                disabled={!generatedCode || shareLoading}
                className={`flex items-center space-x-2 px-4 py-2 text-sm rounded-lg font-medium transition-all ${generatedCode
                  ? "bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white shadow-lg hover:shadow-purple-500/50"
                  : "bg-gray-700/30 text-gray-500 cursor-not-allowed"
                  }`}
              >
                <ShareIcon className="w-5 h-5" />
                <span>Share</span>
              </button>

              <button
                onClick={() => setIsExpanded(!isExpanded)}
                className="p-2 text-gray-400 hover:text-white hover:bg-white/10 rounded-lg transition-all"
                title={isExpanded ? "Collapse" : "Expand"}
              >
                {isExpanded ? (
                  <ExpandIcon className="w-5 h-5" />
                ) : (
                  <CollapseIcon className="w-5 h-5" />
                )}
              </button>
            </div>
          </div>

          <div
            className={`flex-grow overflow-y-auto relative ${activeTab === "code"
              ? "bg-black"
              : "bg-gradient-to-br from-black/20 to-purple-900/10"
              }`}
          >
            {/* Welcome content - only show when not loading, no error, and no files */}
            {!isLoading && !error && (!generatedCode || generatedCode.length === 0) && welcomeContent}
            
            {/* Loading state - show video ONLY when loading AND no files yet */}
            {isLoading && (!generatedCode || generatedCode.length === 0) && (
              <>
                <video
                  src={generation}
                  autoPlay
                  loop
                  muted
                  playsInline
                  preload="auto"
                  className="w-full h-full object-cover"
                />
                <div className="absolute bottom-8 left-1/2 -translate-x-1/2 text-gray-300 animate-pulse z-10">
                  {conversationId
                    ? "Updating your component..."
                    : "Generating your component..."}
                </div>
              </>
            )}

            {/* Loading indicator overlay - show when loading AND files exist (files are being generated) */}
            {isLoading && generatedCode && generatedCode.length > 0 && (
              <div className="absolute top-4 right-4 z-50 bg-black/70 backdrop-blur-sm px-4 py-2 rounded-lg border border-white/20">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 bg-purple-500 rounded-full animate-pulse"></div>
                  <span className="text-xs text-gray-300">
                    {conversationId ? "Updating..." : "Generating..."}
                  </span>
                </div>
              </div>
            )}

            {/* Error state */}
            {error && !isLoading && (
              <div className="flex flex-col items-center justify-center h-full p-8">
                <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-6 max-w-md">
                  <div className="flex items-start space-x-3">
                    <div className="flex-shrink-0 w-8 h-8 bg-red-500 rounded-full flex items-center justify-center">
                      <span className="text-white text-xl">!</span>
                    </div>
                    <div>
                      <h3 className="text-red-400 font-semibold mb-1">Generation Error</h3>
                      <p className="text-gray-300 text-sm">{error}</p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Show preview/code as soon as files start coming in (even during loading) */}
            {(generatedCode && generatedCode.length > 0) && (
              <div className={`absolute inset-0 flex flex-col ${activeTab === "preview" ? "" : "hidden"}`}>
                <CodePreview 
                  code={generatedCode} 
                  vfsCoordinator={vfsCoordinator} 
                  isActive={activeTab === "preview"} 
                  statusMessage={statusMessage}
                  onPreviewReady={setIsPreviewReady}
                />
              </div>
            )}

            {(generatedCode && generatedCode.length > 0) && (
              <div className={`absolute inset-0 ${activeTab === "code" ? "" : "hidden"}`}>
                <CodeViewer code={generatedCode} currentFiles={currentFiles} />
              </div>
            )}

            <div className={`absolute inset-0 flex flex-col ${activeTab === "terminal" ? "" : "hidden"}`}>
              <TerminalView vfsCoordinator={vfsCoordinator} terminalOutput={terminalOutput} setTerminalOutput={setTerminalOutput} />
            </div>
          </div>
        </div>
      </main>

      {showShareModal && (
        <>
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50"
            onClick={() => setShowShareModal(false)}
          />

          <div
            className="fixed top-1/3 left-1/2 -translate-x-1/2
                      w-full max-w-md
                      bg-white/10 backdrop-blur-xl
                      border border-white/20
                      rounded-2xl shadow-2xl
                      z-[60] p-6"
          >
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-bold text-white">Share</h2>
              <button onClick={() => setShowShareModal(false)}>
                ✕
              </button>
            </div>

            {shareLoading ? (
              <div className="flex justify-center py-10">
                <div className="h-8 w-8 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
              </div>
            ) : (
              <>
                <div className="bg-white/5 border border-white/20 rounded-lg p-4 text-center break-all">
                  <p className="text-sm text-gray-300">
                    {shareLink || "N/A"}
                  </p>
                </div>

                <button
                  onClick={() => {
                    navigator.clipboard.writeText(shareLink);
                    setShareCopied(true);
                  }}
                  className="mt-4 w-full bg-gradient-to-r from-purple-600 to-pink-600
                             hover:from-purple-700 hover:to-pink-700 py-2 rounded-lg
                             text-white font-semibold transition-all"
                >
                  {shareCopied ? "Copied!" : "Copy Link"}
                </button>
              </>
            )}
          </div>
        </>
      )}

      <style>
        {`
          @keyframes blob {
            0%, 100% { transform: translate(0, 0) scale(1); }
            25% { transform: translate(20px, -50px) scale(1.1); }
            50% { transform: translate(-20px, 20px) scale(0.9); }
            75% { transform: translate(50px, 50px) scale(1.05); }
          }
          .animate-blob {
            animation: blob 7s infinite;
          }
          .animation-delay-2000 {
            animation-delay: 2s;
          }
          .animation-delay-4000 {
            animation-delay: 4s;
          }
          * {
            user-select: ${isResizing ? 'none' : 'auto'};
          }
        `}
      </style>
    </div>
  );
}

const TabButton = ({ label, icon, isActive, onClick }) => (
  <button
    onClick={onClick}
    className={`flex items-center space-x-2 px-4 py-2.5 text-sm rounded-lg font-medium transition-all ${isActive
      ? "bg-gradient-to-r from-purple-600 to-pink-600 text-white shadow-lg"
      : "text-gray-400 hover:bg-white/10 hover:text-white"
      }`}
  >
    {icon}
    <span>{label}</span>
  </button>
);