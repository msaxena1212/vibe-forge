import React from "react";
import { TrashIcon, FileCodeIcon } from "../pages/components/Icons";

export const HistoryPanel = ({ history, onLoad, onDelete }) => {
  const formatDate = (dateString) => {
    const date = new Date(dateString);
    return date.toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  if (!history || history.length === 0) {
    return (
      <div className="p-6 text-center text-gray-500">
        <FileCodeIcon className="w-16 h-16 mx-auto mb-4 opacity-30" />
        <h3 className="font-semibold text-gray-400">No Saved Components</h3>
        <p className="text-sm">
          Your saved generations will appear here. Generate a component and click
          "Save" to get started.
        </p>
      </div>
    );
  }

  return (
    <div className="p-2">
      <ul className="space-y-2">
        {history.map((item) => (
          <li
            key={item.history_id || item.id}
            className="group relative p-3 bg-gray-800/50 rounded-lg border border-transparent hover:border-purple-500/50 transition-colors"
          >
            <div className="flex items-start space-x-3">
              <FileCodeIcon className="w-6 h-6 text-purple-400 flex-shrink-0 mt-1" />

              <div className="flex-grow">
                <button
                  onClick={() => onLoad(item)}
                  className="w-full text-left"
                >
                  <div className="flex justify-between items-start mb-1">
                    <p className="font-semibold text-gray-200 truncate pr-2 group-hover:text-white">
                      {item.prompt}
                    </p>
                    <span className="text-[10px] text-gray-500 flex-shrink-0">
                      {formatDate(item.createdAt)}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 line-clamp-1 mb-2">
                    {item.description || 'No description'}
                  </p>
                  <div className="flex gap-2">
                    {item.framework && (
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-400 uppercase font-bold">
                        {item.framework}
                      </span>
                    )}
                    {item.tokens !== undefined && (
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-white/5 text-gray-400 font-mono">
                        {(item.tokens || 0).toLocaleString()} tokens
                      </span>
                    )}
                  </div>
                </button>
              </div>

              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(item.history_id);
                }}
                className="p-1 text-gray-500 hover:text-red-400 hover:bg-red-900/50 rounded-md opacity-0 group-hover:opacity-100 transition-opacity"
                aria-label="Delete item"
              >
                <TrashIcon className="w-4 h-4" />
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
};
