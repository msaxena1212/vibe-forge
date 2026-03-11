import React from "react";
import { MagicWandIcon, SparklesIcon } from "../pages/components/Icons";

export const PromptControls = ({
  prompt,
  setPrompt,
  onGenerate,
  isLoading,
}) => {
  const handleKeyDown = (e) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      onGenerate(prompt);
    }
  };

  return (
    <div className="p-4 flex flex-col h-full">
      <div className="flex items-center space-x-2 text-lg font-semibold mb-3 text-gray-300">
        <SparklesIcon className="w-6 h-6 text-purple-400" />
        <span>Describe Your Component</span>
      </div>

      <p className="text-sm text-gray-400 mb-4">
        Be descriptive! Mention colors, interactivity, and functionality. For
        example: "A simple counter with increment, decrement, and reset buttons
        styled in a modern dark theme."
      </p>

      <textarea
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="e.g., A sleek login form with email, password, and a glowing purple submit button..."
        className="flex-grow p-3 bg-gray-800/50 border border-gray-700 rounded-lg text-gray-200 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-purple-500 resize-none"
        disabled={isLoading}
      />

      <div className="mt-4">
        <button
  onClick={() => onGenerate(prompt)}
  disabled={isLoading || !prompt}
  className="
    w-full flex items-center justify-center space-x-2
    px-6 py-3 font-bold text-white
    bg-purple-600 rounded-lg shadow-lg
    hover:bg-purple-700 hover:shadow-xl
    disabled:bg-gray-600 disabled:cursor-not-allowed
    transition-all duration-200
    focus:outline-none focus:ring-2 focus:ring-offset-2
    focus:ring-offset-gray-900 focus:ring-purple-500
  "
>
  {isLoading ? (
    <>
      <svg
        className="animate-spin -ml-1 mr-3 h-5 w-5 text-white"
        xmlns="http://www.w.org/2000/svg"
        fill="none"
        viewBox="0 0 24 24"
      >
        <circle
          className="opacity-25"
          cx="12"
          cy="12"
          r="10"
          stroke="currentColor"
          strokeWidth="4"
        />
        <path
          className="opacity-75"
          fill="currentColor"
          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
        />
      </svg>
      <span>Generating...</span>
    </>
  ) : (
    <>
      <span>Generate</span>
    </>
  )}
</button>

      </div>
    </div>
  );
};
