import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Header } from "./components/Header";
import { HistoryPanel } from "./HistoryPanel";
import { AI_GET_HISTORY_IDS, AI_LIST_PROJECTS_BY_IDS, AI_DELETE_PROJECT } from "../services/LoginService";

export default function HistoryPage() {
  const navigate = useNavigate();
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const fetchHistory = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      // First, get history IDs from historyget API
      const historyIdsResponse = await AI_GET_HISTORY_IDS();
      const historyIds = historyIdsResponse?.id || [];

      // If no IDs, set empty history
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
          code: "", // Files loaded separately from ChromaDB (like test file)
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
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  const handleLoad = (item) => {
    if (!item?.history_id) return;
    // Navigate to app with projectId in URL path
    navigate(`/app/${item.history_id}`);
  };

  const handleDelete = async (historyId) => {
    try {
      await AI_DELETE_PROJECT(historyId);
      setHistory((prev) => prev.filter((h) => h.history_id !== historyId));
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err.message ||
          "Failed to delete history item"
      );
    }
  };
return (
  <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 text-white flex flex-col">
    <Header />

    {loading ? (
      // 🔥 FULL PAGE CENTERED LOADER
      <div className="flex flex-1 items-center justify-center">
        <div className="w-28 h-28 border-8 border-gray-300 border-t-blue-500 rounded-full flex items-center justify-center animate-spin text-blue-400">
          <svg
            viewBox="0 0 24 24"
            fill="currentColor"
            height="40"
            width="40"
            className="animate-pulse"
          >
            <path d="M12.001 4.8c-3.2 0-5.2 1.6-6 4.8 1.2-1.6 2.6-2.2 4.2-1.8.913.228 1.565.89 2.288 1.624C13.666 10.618 15.027 12 18.001 12c3.2 0 5.2-1.6 6-4.8-1.2 1.6-2.6 2.2-4.2 1.8-.913-.228-1.565-.89-2.288-1.624C16.337 6.182 14.976 4.8 12.001 4.8zm-6 7.2c-3.2 0-5.2 1.6-6 4.8 1.2-1.6 2.6-2.2 4.2-1.8.913.228 1.565.89 2.288 1.624 1.177 1.194 2.538 2.576 5.512 2.576 3.2 0 5.2-1.6 6-4.8-1.2 1.6-2.6 2.2-4.2 1.8-.913-.228-1.565-.89-2.288-1.624C10.337 13.382 8.976 12 6.001 12z"></path>
          </svg>
        </div>
      </div>
    ) : (
      // 🔥 NORMAL PAGE CONTENT
      <div className="max-w-4xl mx-auto px-4 py-6 w-full">
        <div className="flex items-center justify-between mb-4">
          <h1 className="text-2xl font-bold">History</h1>
          <button
            onClick={() => navigate("/app")}
            className="px-4 py-2 text-sm rounded-lg font-medium transition-all bg-white/10 text-gray-300 hover:bg-white/20 hover:text-white"
          >
            + new
          </button>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-300 text-sm">
            {error}
          </div>
        )}

        <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl overflow-hidden">
          <div className="p-4 border-b border-white/10 flex items-center justify-between">
            <p className="text-sm text-gray-300">
              {history.length} item(s)
            </p>
            <button
              onClick={fetchHistory}
              className="px-3 py-1.5 text-xs rounded-lg font-medium transition-all bg-white/10 text-gray-300 hover:bg-white/20 hover:text-white"
            >
              Refresh
            </button>
          </div>

          <HistoryPanel
            history={history}
            onLoad={handleLoad}
            onDelete={handleDelete}
          />
        </div>
      </div>
    )}
  </div>
);}