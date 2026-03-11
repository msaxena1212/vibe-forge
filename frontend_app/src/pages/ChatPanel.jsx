import React, { useState, useRef, useEffect } from "react";
import {StopGeneration} from "../services/LoginService";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

// Magic Wand Icon Component
const MagicWandIcon = ({ className }) => (
  <svg
    className={className}
    fill="none"
    stroke="currentColor"
    viewBox="0 0 24 24"
    xmlns="http://www.w3.org/2000/svg"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={2}
      d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z"
    />
  </svg>
);

// Enhanced Message Component for professional formatting
// const EnhancedMessage = ({ content }) => {
//   // Parse the content to identify different sections
//   const parseContent = (text) => {
//     const sections = [];
//     const lines = text.split('\n');
//     let currentSection = null;
//     let currentList = null;

//     lines.forEach((line) => {
//       // Main headings (numbered sections like "1. Homepage:")
//       if (/^\d+\.\s+.+:/.test(line)) {
//         if (currentList) {
//           if (currentSection) currentSection.items = currentList;
//           currentList = null;
//         }
//         if (currentSection) sections.push(currentSection);
        
//         currentSection = {
//           type: 'section',
//           title: line.replace(/^\d+\.\s+/, '').replace(/:$/, ''),
//           items: []
//         };
//       }
//       // Bullet points
//       else if (/^\*\s+/.test(line) || /^-\s+/.test(line)) {
//         const cleanLine = line.replace(/^[\*-]\s+/, '');
//         const [title, ...descParts] = cleanLine.split(':');
        
//         if (!currentList) currentList = [];
//         currentList.push({
//           title: title.trim(),
//           description: descParts.join(':').trim()
//         });
//       }
//       // Regular paragraphs
//       else if (line.trim() && !line.match(/^(What you can do next|Let me know)/i)) {
//         if (currentList && currentSection) {
//           currentSection.items = currentList;
//           currentList = null;
//         }
        
//         if (!currentSection || currentSection.type === 'section') {
//           sections.push({
//             type: 'paragraph',
//             content: line.trim()
//           });
//         }
//       }
//     });

//     if (currentList && currentSection) {
//       currentSection.items = currentList;
//     }
//     if (currentSection) sections.push(currentSection);

//     return sections;
//   };

//   const sections = parseContent(content);

//   return (
//     <div className="space-y-6">
//       {sections.map((section, idx) => {
//         if (section.type === 'paragraph') {
//           return (
//             <p key={idx} className="text-gray-300 leading-relaxed">
//               {section.content}
//             </p>
//           );
//         }

//         if (section.type === 'section') {
//           return (
//             <div key={idx} className="space-y-3">
//               {/* Section Header */}
//               <div className="flex items-center gap-3 pb-2 border-b border-purple-500/30">
//                 <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center text-white font-bold text-sm">
//                   {idx + 1}
//                 </div>
//                 <h3 className="text-lg font-semibold text-white">
//                   {section.title}
//                 </h3>
//               </div>

//               {/* Section Items */}
//               <div className="space-y-2 pl-2">
//                 {section.items.map((item, itemIdx) => (
//                   <div
//                     key={itemIdx}
//                     className="group flex gap-3 p-3 rounded-lg hover:bg-white/5 transition-all duration-200"
//                   >
//                     <div className="flex-shrink-0 w-1.5 h-1.5 rounded-full bg-purple-400 mt-2 group-hover:scale-150 transition-transform" />
//                     <div className="flex-1">
//                       <span className="font-medium text-purple-300">
//                         {item.title}
//                       </span>
//                       {item.description && (
//                         <span className="text-gray-400">
//                           : {item.description}
//                         </span>
//                       )}
//                     </div>
//                   </div>
//                 ))}
//               </div>
//             </div>
//           );
//         }

//         return null;
//       })}
//     </div>
//   );
// };

export const ChatPanel = ({
  messages = [],
  onSendMessage,
  isLoading = false,
  conversationId, 
  statusMessage = "",
  filePaths = [],
  reasoning = "",
  plannerReasoning = "",
}) => {
  const [input, setInput] = useState("");
  const [isReasoningOpen, setIsReasoningOpen] = useState(true);
  const [displayedReasoning, setDisplayedReasoning] = useState("");
  const [displayedStatusMessage, setDisplayedStatusMessage] = useState("");
  const [plannerDecision, setPlannerDecision] = useState(null); // null | "approved" | "rejected"
  const [plannerActionLoading, setPlannerActionLoading] = useState(false);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isLoading]);

  // Reset planner approval state whenever a new planner reasoning arrives
  useEffect(() => {
    if (plannerReasoning) {
      setPlannerDecision(null);
      setPlannerActionLoading(false);
    }
  }, [plannerReasoning]);

  // Auto-approve planner reasoning after 3 seconds (if no manual decision)
  // Disabled for now.
  
  useEffect(() => {
    if (!plannerReasoning) return;
    if (plannerDecision !== null) return;

    const t = setTimeout(() => {
      setPlannerDecision((prev) => (prev === null ? "approved" : prev));
    }, 5000);

    return () => clearTimeout(t);
  }, [plannerReasoning, plannerDecision]);

  // Typing effect for reasoning text
  useEffect(() => {
    if (!reasoning || !isReasoningOpen) {
      setDisplayedReasoning("");
      return;
    }

    // Reset when reasoning changes
    setDisplayedReasoning("");
    
    let currentIndex = 0;
    const typingSpeed = 20; // milliseconds per character (adjust for speed)

    const typeNextChar = () => {
      if (currentIndex < reasoning.length) {
        setDisplayedReasoning(reasoning.slice(0, currentIndex + 1));
        currentIndex++;
        setTimeout(typeNextChar, typingSpeed);
      }
    };

    // Start typing after a small delay
    const timeoutId = setTimeout(typeNextChar, 100);

    return () => {
      clearTimeout(timeoutId);
    };
  }, [reasoning, isReasoningOpen]);

  // Typing effect for status message (supports incremental updates)
  useEffect(() => {
    if (!statusMessage) {
      setDisplayedStatusMessage("");
      return;
    }

    const typingSpeed = 15; // slightly faster than reasoning
    const startIndex =
      statusMessage.startsWith(displayedStatusMessage)
        ? displayedStatusMessage.length
        : 0;

    if (startIndex === 0) setDisplayedStatusMessage("");

    let currentIndex = startIndex;

    const typeNextChar = () => {
      if (currentIndex < statusMessage.length) {
        setDisplayedStatusMessage(statusMessage.slice(0, currentIndex + 1));
        currentIndex++;
        timeoutId = setTimeout(typeNextChar, typingSpeed);
      }
    };

    let timeoutId = setTimeout(typeNextChar, 60);

    return () => clearTimeout(timeoutId);
    // intentionally depends on displayedStatusMessage to "continue" typing as new chars arrive
  }, [statusMessage, displayedStatusMessage]);


  const handleStop = async () => {
  try {
    await StopGeneration({ project_id: conversationId});
  } catch (e) {
    console.error("Stop failed:", e);
  }
};

  const handlePlannerApprove = () => {
    setPlannerDecision("approved");
  };

  const handlePlannerReject = async () => {
    if (!conversationId) return;
    try {
      setPlannerActionLoading(true);
      await StopGeneration({ project_id: conversationId });
      setPlannerDecision("rejected");
    } catch (e) {
      console.error("Stop failed:", e);
    } finally {
      setPlannerActionLoading(false);
    }
  };


  const handleSubmit = () => {
    if (!input.trim() || isLoading) return;
    onSendMessage(input.trim());
    setInput("");
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const suggestedPrompts = [
    "Create a login form with validation",
    "Build a todo list with drag and drop",
    "Make a weather dashboard",
    "Create a pricing table component",
  ];

  return (
    <div className="flex flex-col h-full">
      {/* CHAT AREA */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center px-4">
            <MagicWandIcon className="w-16 h-16 text-purple-400 mb-4" />
            <h3 className="text-xl font-bold text-white mb-2">
              Start a Conversation
            </h3>
            <p className="text-gray-400 text-sm mb-6">
              Describe what you want to build and I'll help you create it
            </p>

            <div className="space-y-2 w-full max-w-sm">
              <p className="text-xs text-gray-500 mb-2">Try these prompts:</p>
              {suggestedPrompts.map((prompt, index) => (
                <button
                  key={index}
                  onClick={() => onSendMessage(prompt)}
                  className="w-full text-left px-4 py-2 bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg text-sm text-gray-300 transition-all"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            {messages.map((message, index) => (
              <div
                key={index}
                className={`flex ${
                  message.role === "user"
                    ? "justify-end"
                    : "justify-start"
                }`}
              >
                <div
                  className={`max-w-[80%] rounded-2xl px-4 py-3 border ${
                    message.role === "user"
                      ? "bg-gradient-to-r from-purple-600 to-pink-600 text-white border-transparent"
                      : "bg-white/10 text-gray-200 border-white/10"
                  }`}
                >

                <div className="prose prose-invert max-w-none text-sm">
                  {message.role === "assistant" ? (
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {message.content}
                    </ReactMarkdown>
                  ) : (
                    message.content
                  )}
                </div>

                  {message.timestamp && (
                    <span className="text-xs opacity-60 mt-1 block">
                      {new Date(message.timestamp).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  )}
                </div>
              </div>
            ))}


            {/* Typing indicator */}
            {isLoading && (
              <div className="flex justify-start">
                <div className="bg-white/10 border border-white/10 rounded-2xl px-4 py-3 space-y-2 max-w-[80%]">
{     !statusMessage &&  (            <div className="flex items-center space-x-2">
                    <div className="w-2 h-2 bg-purple-500 rounded-full animate-bounce" />
                    <div
                      className="w-2 h-2 bg-purple-500 rounded-full animate-bounce"
                      style={{ animationDelay: "0.2s" }}
                    />
                    <div
                      className="w-2 h-2 bg-purple-500 rounded-full animate-bounce"
                      style={{ animationDelay: "0.4s" }}
                    />
                  </div>)}

                  {statusMessage && (
                    <p className="text-xs text-purple-200 italic">
                      {displayedStatusMessage}
                      {displayedStatusMessage.length < statusMessage.length && (
                        <span className="inline-block ml-1 animate-pulse">|</span>
                      )}
                    </p>
                  )}
                  {/* reasoning streaming (collapsible) */}
                  {reasoning && (
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => setIsReasoningOpen((v) => !v)}
                        aria-expanded={isReasoningOpen}
                        className="w-full flex items-center justify-between text-xs text-gray-300 hover:text-white transition select-none"
                      >
                        <span className="font-medium">Reasoning</span>
                        <svg
                          className={`w-4 h-4 transition-transform ${
                            isReasoningOpen ? "rotate-180" : ""
                          }`}
                          viewBox="0 0 20 20"
                          fill="currentColor"
                          aria-hidden="true"
                        >
                          <path
                            fillRule="evenodd"
                            d="M5.23 7.21a.75.75 0 011.06.02L10 10.94l3.71-3.71a.75.75 0 111.06 1.06l-4.24 4.24a.75.75 0 01-1.06 0L5.21 8.29a.75.75 0 01.02-1.08z"
                            clipRule="evenodd"
                          />
                        </svg>
                      </button>

                      {isReasoningOpen && (
                        <div className="mt-2 text-xs text-gray-300 font-mono space-y-1 pr-1">
                          {displayedReasoning.split("\n").map(
                            (line, i) =>
                              line.trim() && (
                                <p key={i} className="animate-fade-in">
                                  {line}
                                </p>
                              )
                          )}
                          {/* Show blinking cursor while typing */}
                          {displayedReasoning.length < reasoning.length && (
                            <span className="inline-block w-2 h-3 bg-purple-400 ml-1 animate-pulse">|</span>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Planner reasoning approval bubble (separate from existing bubbles) */}
            {plannerReasoning && (
              <div className="flex justify-start">
                <div className="max-w-[80%] rounded-2xl px-5 py-4 border bg-gradient-to-br from-white/15 to-white/5 text-gray-200 border-purple-500/30 backdrop-blur-md shadow-xl space-y-4 relative overflow-hidden">
                  {/* Animated background gradient */}
                  <div className="absolute inset-0 bg-gradient-to-r from-purple-500/10 via-pink-500/10 to-purple-500/10 animate-pulse opacity-50"></div>
                  
                  {/* Content wrapper */}
                  <div className="relative z-10 space-y-4">
                    {/* Header with icon and status */}
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        {/* Animated code icon */}
                        <div className="relative">
                          <svg className="w-5 h-5 text-purple-400 animate-pulse" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" />
                          </svg>
                          <div className="absolute inset-0 bg-purple-400/30 rounded-full blur-sm animate-ping"></div>
                        </div>
                        <span className="text-sm font-bold text-transparent bg-clip-text bg-gradient-to-r from-purple-300 to-pink-300">
                          Generation Plan
                        </span>
                      </div>
                      {plannerDecision === "approved" && (
                        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-green-500/20 border border-green-500/40">
                          <svg className="w-3.5 h-3.5 text-green-300" fill="currentColor" viewBox="0 0 20 20">
                            <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                          </svg>
                          <span className="text-xs font-semibold text-green-300">Approved</span>
                        </div>
                      )}
                      {plannerDecision === "rejected" && (
                        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-500/20 border border-red-500/40">
                          <svg className="w-3.5 h-3.5 text-red-300" fill="currentColor" viewBox="0 0 20 20">
                            <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                          </svg>
                          <span className="text-xs font-semibold text-red-300">Rejected</span>
                        </div>
                      )}
                      {!plannerDecision && (
                        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-yellow-500/20 border border-yellow-500/40">
                          <div className="w-2 h-2 bg-yellow-400 rounded-full animate-pulse"></div>
                          <span className="text-xs font-semibold text-yellow-300">Pending Review</span>
                        </div>
                      )}
                    </div>

                    {/* Reasoning content with better styling */}
                    <div className="text-sm text-gray-200 whitespace-pre-wrap leading-relaxed bg-black/20 rounded-lg p-3 border border-white/10 font-mono text-xs">
                      {plannerReasoning}
                    </div>

                    {/* Status messages and actions */}
                    {plannerDecision === "approved" ? (
                      <div className="flex items-center gap-2 p-3 rounded-lg bg-gradient-to-r from-green-500/20 to-emerald-500/20 border border-green-500/30">
                        <svg className="w-4 h-4 text-green-300 animate-bounce" fill="currentColor" viewBox="0 0 20 20">
                          <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                        </svg>
                        <div className="flex-1">
                          <p className="text-xs font-semibold text-green-300">Plan Approved!</p>
                          <p className="text-xs text-green-200/80 mt-0.5">Code generation in progress... This may take 40-50 minutes</p>
                        </div>
                      </div>
                    ) : plannerDecision === "rejected" ? (
                      <div className="flex items-center gap-2 p-3 rounded-lg bg-gradient-to-r from-red-500/20 to-rose-500/20 border border-red-500/30">
                        <svg className="w-4 h-4 text-red-300" fill="currentColor" viewBox="0 0 20 20">
                          <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
                        </svg>
                        <p className="text-xs font-semibold text-red-300">Generation stopped by user</p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {/* Info message */}
                        <div className="flex items-start gap-2 p-2.5 rounded-lg bg-blue-500/10 border border-blue-500/20">
                          <svg className="w-4 h-4 text-blue-300 mt-0.5 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
                            <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
                          </svg>
                          <p className="text-xs text-blue-200 leading-relaxed">
                            Review the plan above. Once approved, code generation will begin and may take 40-50 minutes. You can monitor progress in real-time.
                          </p>
                        </div>
                        
                        {/* Action buttons with enhanced styling */}
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={handlePlannerApprove}
                            disabled={plannerActionLoading}
                            className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 text-sm rounded-lg font-semibold transition-all duration-200 bg-gradient-to-r from-green-600/30 to-emerald-600/30 text-green-200 border border-green-500/40 hover:from-green-600/40 hover:to-emerald-600/40 hover:border-green-400/60 hover:shadow-lg hover:shadow-green-500/20 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed group"
                          >
                            <svg className="w-4 h-4 group-hover:scale-110 transition-transform" fill="currentColor" viewBox="0 0 20 20">
                              <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                            </svg>
                            <span>Approve & Start</span>
                          </button>
                          <button
                            type="button"
                            onClick={handlePlannerReject}
                            disabled={plannerActionLoading || !conversationId}
                            className="flex items-center justify-center gap-2 px-4 py-2.5 text-sm rounded-lg font-semibold transition-all duration-200 bg-gradient-to-r from-red-600/30 to-rose-600/30 text-red-200 border border-red-500/40 hover:from-red-600/40 hover:to-rose-600/40 hover:border-red-400/60 hover:shadow-lg hover:shadow-red-500/20 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed group"
                            title={!conversationId ? "No project id yet" : "Stop generation"}
                          >
                            {plannerActionLoading ? (
                              <>
                                <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                </svg>
                                <span>Stopping...</span>
                              </>
                            ) : (
                              <>
                                <svg className="w-4 h-4 group-hover:scale-110 transition-transform" fill="currentColor" viewBox="0 0 20 20">
                                  <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                                </svg>
                                <span>Reject</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
            
            {/* File generation bubble */}
{isLoading && filePaths && filePaths.length > 0 && (
  <div className="flex justify-start">
    <div className="max-w-[80%] rounded-2xl px-4 py-3 border bg-white/10 border-white/10 backdrop-blur-md shadow-lg space-y-3">

      {/* Header */}
      <div className="flex items-center gap-2 text-purple-300 text-sm font-medium">
        <div className="w-2 h-2 bg-purple-400 rounded-full animate-pulse"></div>
        Generating project files...
      </div>

      {/* File List */}
      <div className="flex flex-col gap-1 max-h-40 overflow-y-auto pr-1">
        {filePaths.map((path, index) => (
          <div
            key={index}
            className="flex items-center gap-2 text-xs text-gray-300 font-mono bg-white/5 px-2 py-1 rounded-md hover:bg-white/10 transition"
          >
            {/* Animated check icon */}
            <span className="text-green-400 animate-pulse">✓</span>

            {/* File path */}
            <span className="break-all">{path}</span>
          </div>
        ))}
      </div>

      {/* Subtle progress bar */}
      <div className="w-full h-1 bg-white/10 rounded-full overflow-hidden">
        <div className="h-full bg-gradient-to-r from-purple-500 to-pink-500 animate-pulse w-1/2"></div>
      </div>

    </div>
  </div>
)}
          </>
        )}

        <div ref={messagesEndRef} />
      </div>


      {/* INPUT AREA */}
      <div className="border-t border-white/10 p-4 bg-white/5">
        <div className="flex gap-2">
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Describe the component you want to create..."
            disabled={isLoading}
            rows={1}
            className="flex-1 bg-white/10 border border-white/10 rounded-xl px-4 py-3 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-purple-500 resize-none min-h-[52px] max-h-32"
          />
          <button
            onClick={
              input.trim() && !isLoading
                ? handleSubmit
                : isLoading
                ? handleStop
                : undefined
            }
            disabled={!input.trim() && !isLoading}
            className={`px-6 py-3 rounded-xl font-medium transition-all flex items-center justify-center ${
              isLoading
                ? "bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 border-purple-500 shadow-lg"
                : input.trim()
                ? "bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 border-purple-500 shadow-lg text-white"
                : "bg-gray-700/30 text-gray-500 border-gray-600 cursor-not-allowed"
            }`}
          >
            {isLoading ? (
              <div className="w-4 h-4 bg-white rounded-sm"></div>
            ) : (
              <span className="text-white">➤</span>
            )}
          </button>
        </div>

        <p className="text-xs text-gray-500 mt-2 text-center">
          Press Enter to send, Shift + Enter for new line
        </p>
      </div>
    </div>
  );
};

export default ChatPanel;