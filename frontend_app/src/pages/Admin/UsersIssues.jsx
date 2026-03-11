import React, { useEffect, useState } from "react";
import { getAllQueries, updateQueryByAdmin } from "../../services/LoginService";
import { toast } from "react-toastify";
import {
  CheckCircle,
  Clock,
  MessageSquare,
  X,
  Send,
} from "lucide-react";
import { AdminHeader } from "../Admin/adminHeader";
import AdminSidebar from "../Admin/adminSidebar";
import { useFormik } from "formik";
import * as Yup from "yup";

export default function UsersIssues() {
  const [issues, setIssues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedIssue, setSelectedIssue] = useState(null);
  const [updating, setUpdating] = useState(false);
  const [isResolvedUI, setIsResolvedUI] = useState(false);

  const fetchIssues = async () => {
    try {
      const res = await getAllQueries();
      const sortedIssues = (res.data || []).sort(
        (a, b) => new Date(b.updated_at) - new Date(a.updated_at)
      );
      setIssues(sortedIssues);
    } catch {
      toast.error("Failed to load issues");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchIssues();
  }, []);

  const formatDateTime = (iso) => {
    if (!iso) return "-";
    const d = new Date(iso);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(d.getDate()).padStart(2, "0")} ${String(
      d.getHours()
    ).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  };

  const getStatusStyles = (status) => {
    switch (status) {
      case "Resolved":
        return "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30";
      case "IN_PROGRESS":
        return "bg-blue-500/20 text-blue-400 border border-blue-500/30";
      default:
        return "bg-amber-500/20 text-amber-400 border border-amber-500/30";
    }
  };

  const formik = useFormik({
    enableReinitialize: true,
    initialValues: {
      message: "",
      status: selectedIssue?.status || "Pending",
    },
    validationSchema: Yup.object({
      message: Yup.string().trim().required("Reply is required"),
      status: Yup.string().required(),
    }),
 onSubmit: async (values, { resetForm }) => {
  try {
    setUpdating(true);

    await updateQueryByAdmin(selectedIssue.id, {
      message: values.message,
      status: values.status,
    });

    //toast.success("Reply sent successfully");

    // APPEND MESSAGE LOCALLY (KEY FIX)
    setSelectedIssue((prev) => ({
      ...prev,
      status: values.status,
      messages: [
        ...prev.messages,
        {
          message: values.message,
          sender_role: "ADMIN",
          created_at: new Date().toISOString(),
        },
      ],
    }));

    // SHOW RESOLVED UI AFTER SUCCESS
    if (values.status === "Resolved") {
      setIsResolvedUI(true);
    }

    resetForm({
      values: {
        message: "",
        status: values.status,
      },
    });

    fetchIssues();
  } catch {
    toast.error("Failed to update issue");
  } finally {
    setUpdating(false);
  }
},
  });

  return (
    <div className="min-h-screen flex bg-slate-950">
      <AdminSidebar />

      <div className="flex-1 ml-64 flex flex-col">
        <AdminHeader />

        <main className="p-6 max-w-7xl mx-auto w-full">
          <h1 className="text-3xl font-bold text-white mb-6">
            User Issues Management
          </h1>

          {loading ? (
            <p className="text-gray-400">Loading...</p>
          ) : (
            <table className="w-full bg-slate-900 rounded-xl overflow-hidden">
              <thead className="bg-slate-800 text-slate-300 text-sm">
                <tr>
                  <th className="p-4 text-left">User</th>
                  <th className="p-4 text-left">Email</th>
                  <th className="p-4 text-left">Status</th>
                  <th className="p-4 text-left">Updated</th>
                  <th className="p-4 text-left">Action</th>
                </tr>
              </thead>
              <tbody>
                {issues.map((issue) => (
                  <tr
                    key={issue.id}
                    className="border-t border-slate-800 hover:bg-slate-800/40"
                  >
                    <td className="p-4 text-slate-300">
                      {issue.first_name} {issue.last_name}
                    </td>
                    <td className="p-4 text-slate-400">{issue.username}</td>
                    <td className="p-4">
                      <span
                        className={`px-3 py-1 rounded-full text-xs ${getStatusStyles(
                          issue.status
                        )}`}
                      >
                        {issue.status}
                      </span>
                    </td>
                    <td className="p-4 text-slate-400">
                      {formatDateTime(issue.updated_at)}
                    </td>
                    <td className="p-4">
                      <button
                        onClick={() => {
                          setSelectedIssue(issue);
                          setIsResolvedUI(issue.status === "Resolved");
                        }}
                        className="px-4 py-2 bg-purple-600 hover:bg-purple-700 rounded-lg text-white text-sm flex items-center gap-2"
                      >
                        <MessageSquare size={16} />
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </main>
      </div>

      {/* ================= MODAL ================= */}
      {selectedIssue && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="bg-slate-900 w-full max-w-4xl rounded-xl shadow-xl flex flex-col h-[700px]">

            {/* Header */}
            <div className="p-4 border-b border-slate-700 flex justify-between items-center">
              <div>
                <p className="text-xs text-gray-400">#{selectedIssue.id}</p>
                <h2 className="text-lg text-white">
                  {selectedIssue.subject}
                </h2>
              </div>

              <div className="flex items-center gap-3">
                <select
                  name="status"
                  value={formik.values.status}
                  onChange={formik.handleChange}
                  className="bg-slate-800 border border-slate-700 text-sm text-white rounded-lg px-3 py-2 cursor-pointer"
                >
                  <option value="Pending">Pending</option>
                  <option value="IN_PROGRESS">In Progress</option>
                  <option value="Resolved">Resolved</option>
                </select>

                <button onClick={() => setSelectedIssue(null)}>
                  <X className="text-gray-400" />
                </button>
              </div>
            </div>

            {/* Conversation */}
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {selectedIssue.messages.map((msg, i) => (
                <div
                  key={i}
                  className={`flex ${
                    msg.sender_role === "USER"
                      ? "justify-end"
                      : "justify-start"
                  }`}
                >
                  <div
                    className={`max-w-[75%] p-4 rounded-lg text-sm border ${
                      msg.sender_role === "USER"
                        ? "bg-purple-600/20 border-purple-400/30 text-purple-200"
                        : "bg-emerald-600/20 border-emerald-400/30 text-emerald-200"
                    }`}
                  >
                    <p>{msg.message}</p>
                    <p className="text-xs text-gray-400 mt-2 text-right">
                      {formatDateTime(msg.created_at)}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {/* Reply / Resolved UI */}
            {!isResolvedUI ? (
              <form
                onSubmit={formik.handleSubmit}
                className="p-4 border-t border-slate-700 flex gap-3"
              >
                <div className="flex-1">
                  <input
                    name="message"
                    className="w-full px-4 py-3 rounded-lg bg-slate-800 border border-slate-700 text-white"
                    placeholder="Type your reply..."
                    value={formik.values.message}
                    onChange={formik.handleChange}
                  />
                  {formik.touched.message && formik.errors.message && (
                    <p className="text-red-400 text-xs mt-1">
                      {formik.errors.message}
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={updating}
                  className="px-6 py-3 bg-purple-600 hover:bg-purple-700 rounded-lg text-white flex items-center gap-2"
                >
                  <Send size={16} />
                  Send
                </button>
              </form>
            ) : (
              <div className="p-4 text-center bg-emerald-500/10 border-t border-emerald-500/30">
                <CheckCircle className="mx-auto text-emerald-400 mb-2" />
                <p className="text-emerald-400 text-sm">
                  This issue has been resolved
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      <style>{`
        @keyframes fadeIn {
          from {
            opacity: 0;
            transform: translateY(10px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        
        @keyframes scaleIn {
          from {
            opacity: 0;
            transform: scale(0.95);
          }
          to {
            opacity: 1;
            transform: scale(1);
          }
        }
        
        .line-clamp-2 {
          display: -webkit-box;
          -webkit-line-clamp: 2;
          -webkit-box-orient: vertical;
          overflow: hidden;
        }
      `}</style>
    </div>
  );
}