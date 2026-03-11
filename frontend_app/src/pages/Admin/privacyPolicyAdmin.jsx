import React, { useEffect, useState } from "react";
import { Eye, Plus, X, Search, FileText, Calendar, AlertCircle } from "lucide-react";
import { toast } from "react-toastify";
import AdminSidebar from "../Admin/adminSidebar";
import { AdminHeader } from "../Admin/adminHeader";
import {
  CreatePrivacyPolicyAdmin,
  getprivacyPolicyAdminViewList,
} from "../../services/LoginService";

import { Formik, Field, ErrorMessage } from "formik";
import * as Yup from "yup";

const PolicySchema = Yup.object().shape({
  title: Yup.string().required("Title is required"),
  content: Yup.string().required("Content is required"),
  status: Yup.boolean(),
});

export default function PrivacyPolicyList() {
  const [policies, setPolicies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedPolicy, setSelectedPolicy] = useState(null);
  const [showForm, setShowForm] = useState(false);

  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const POLICIES_PER_PAGE = 8;

  const fetchPolicies = async () => {
    try {
      const res = await getprivacyPolicyAdminViewList();
      setPolicies(res.data || []);
    } catch {
      toast.error("Failed to load privacy policies");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPolicies();
  }, []);

  const filteredPolicies = policies.filter((policy) =>
    policy.title?.toLowerCase().includes(search.toLowerCase())
  );

  const totalPages = Math.ceil(filteredPolicies.length / POLICIES_PER_PAGE);

  const paginatedPolicies = filteredPolicies.slice(
    (currentPage - 1) * POLICIES_PER_PAGE,
    currentPage * POLICIES_PER_PAGE
  );

  return (
    <div className="min-h-screen flex bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950">
      <AdminSidebar />

      <div className="flex-1 ml-64 flex flex-col">
        <AdminHeader />

        <main className="p-8 max-w-7xl mx-auto w-full">
          {showForm && (
            <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-4">
              <div className="bg-gradient-to-b from-slate-800 to-slate-900 w-full max-w-2xl rounded-2xl shadow-2xl border border-slate-700/50">
                <div className="p-6 border-b border-slate-700/50 flex justify-between items-center">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-purple-600/20 rounded-lg">
                      <FileText className="text-purple-400" size={20} />
                    </div>
                    <h2 className="text-xl font-semibold text-white">Create Privacy Policy</h2>
                  </div>
                  <button 
                    onClick={() => setShowForm(false)}
                    className="p-2 hover:bg-slate-700/50 rounded-lg transition-colors"
                  >
                    <X className="text-gray-400 hover:text-white" size={20} />
                  </button>
                </div>

                <Formik
                  initialValues={{ title: "", content: "", status: true }}
                  validationSchema={PolicySchema}
                  onSubmit={async (values, { setSubmitting, resetForm }) => {
                    try {
                      await CreatePrivacyPolicyAdmin(values);
                      toast.success("Policy created successfully");
                      resetForm();
                      setShowForm(false);
                      fetchPolicies();
                    } catch {
                      toast.error("Failed to create policy");
                    } finally {
                      setSubmitting(false);
                    }
                  }}
                >
                  {({ handleSubmit, isSubmitting }) => (
                    <div className="p-6 space-y-5">
                      <div>
                        <label className="block text-slate-300 text-sm font-medium mb-2">
                          Policy Title
                        </label>
                        <Field
                          name="title"
                          placeholder="e.g., Data Collection and Usage Policy"
                          className="w-full px-4 py-3 rounded-xl bg-slate-900/50 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:border-transparent transition-all"
                        />
                        <ErrorMessage
                          name="title"
                          component="div"
                          className="text-red-400 text-xs mt-1"
                        />
                      </div>

                      <div>
                        <label className="block text-slate-300 text-sm font-medium mb-2">
                          Policy Content
                        </label>
                        <Field
                          as="textarea"
                          name="content"
                          rows={8}
                          placeholder="Enter the detailed privacy policy content..."
                          className="w-full px-4 py-3 rounded-xl bg-slate-900/50 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:border-transparent transition-all resize-none"
                        />
                        <ErrorMessage
                          name="content"
                          component="div"
                          className="text-red-400 text-xs mt-1"
                        />
                      </div>

                      <div className="flex justify-end gap-3 pt-4 border-t border-slate-700/50">
                        <button
                          type="button"
                          onClick={() => setShowForm(false)}
                          className="px-6 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-medium transition-colors"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={handleSubmit}
                          disabled={isSubmitting}
                          className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-purple-700 hover:from-purple-700 hover:to-purple-800 text-white font-medium disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-lg shadow-purple-600/20"
                        >
                          {isSubmitting ? "Creating..." : "Create Policy"}
                        </button>
                      </div>
                    </div>
                  )}
                </Formik>
              </div>
            </div>
          )}

          <div className="mb-8">
            <div className="flex items-center gap-3 mb-2">
              <div className="p-3 bg-purple-600/20 rounded-xl">
                <FileText className="text-purple-400" size={28} />
              </div>
              <div>
                <h1 className="text-3xl font-bold text-white">
                  Privacy Policy Management
                </h1>
                <p className="text-slate-400 text-sm mt-1">
                  Manage and organize your privacy policies
                </p>
              </div>
            </div>
          </div>

          <div className="bg-gradient-to-r from-slate-800/50 to-slate-900/50 backdrop-blur-sm border border-slate-700/50 rounded-2xl p-5 mb-6 shadow-xl">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                <input
                  type="text"
                  placeholder="Search policies by title..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="w-full pl-12 pr-4 py-3 rounded-xl bg-slate-900/50 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:border-transparent transition-all"
                />
              </div>

              <button
                onClick={() => setShowForm(true)}
                className="flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-purple-600 to-purple-700 hover:from-purple-700 hover:to-purple-800 text-white font-medium transition-all shadow-lg shadow-purple-600/20"
              >
                <Plus size={18} />
                <span>Add New Policy</span>
              </button>
            </div>

            <div className="flex gap-6 mt-5 pt-5 border-t border-slate-700/30">
              <div className="flex items-center gap-2 text-sm">
                <div className="w-2 h-2 rounded-full bg-purple-500"></div>
                <span className="text-slate-400">Total Policies:</span>
                <span className="text-white font-semibold">{policies.length}</span>
              </div>
              <div className="flex items-center gap-2 text-sm">
                <div className="w-2 h-2 rounded-full bg-blue-500"></div>
                <span className="text-slate-400">Filtered Results:</span>
                <span className="text-white font-semibold">{filteredPolicies.length}</span>
              </div>
            </div>
          </div>

          {loading ? (
            <div className="flex flex-col items-center justify-center py-20">
              <div className="animate-spin rounded-full h-12 w-12 border-4 border-purple-600 border-t-transparent"></div>
              <p className="text-slate-400 mt-4">Loading policies...</p>
            </div>
          ) : (
            <>
              <div className="bg-gradient-to-b from-slate-800/50 to-slate-900/50 backdrop-blur-sm border border-slate-700/50 rounded-2xl overflow-hidden shadow-2xl">
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="bg-slate-800/80 border-b border-slate-700/50">
                      <tr>
                        <th className="px-6 py-4 text-left text-xs font-semibold text-slate-300 uppercase tracking-wider">
                          Policy Title
                        </th>
                        <th className="px-6 py-4 text-left text-xs font-semibold text-slate-300 uppercase tracking-wider">
                          Created Date
                        </th>
                        <th className="px-6 py-4 text-center text-xs font-semibold text-slate-300 uppercase tracking-wider">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-700/30">
                      {paginatedPolicies.length > 0 ? (
                        paginatedPolicies.map((policy) => (
                          <tr
                            key={policy.id}
                            className="hover:bg-slate-800/40 transition-colors group"
                          >
                            <td className="px-6 py-4">
                              <div className="flex items-center gap-3">
                                <div className="p-2 bg-purple-600/10 rounded-lg group-hover:bg-purple-600/20 transition-colors">
                                  <FileText className="text-purple-400" size={16} />
                                </div>
                                <span className="text-slate-200 font-medium">
                                  {policy.title}
                                </span>
                              </div>
                            </td>
                            <td className="px-6 py-4">
                              <div className="flex items-center gap-2 text-slate-400">
                                <Calendar size={14} />
                                <span className="text-sm">{formatDate(policy.created_at)}</span>
                              </div>
                            </td>
                            <td className="px-6 py-4 text-center">
                              <button
                                onClick={() => setSelectedPolicy(policy)}
                                className="inline-flex items-center gap-2 px-4 py-2 bg-purple-600/20 hover:bg-purple-600 border border-purple-600/30 hover:border-purple-600 rounded-lg text-purple-400 hover:text-white text-sm font-medium transition-all"
                              >
                                <Eye size={16} />
                                <span>View Details</span>
                              </button>
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan="3" className="px-6 py-12">
                            <div className="flex flex-col items-center justify-center text-center">
                              <div className="p-4 bg-slate-800 rounded-full mb-4">
                                <AlertCircle className="text-slate-600" size={32} />
                              </div>
                              <p className="text-slate-400 text-lg font-medium">No policies found</p>
                              <p className="text-slate-500 text-sm mt-1">
                                {search ? "Try adjusting your search" : "Create your first privacy policy to get started"}
                              </p>
                            </div>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {totalPages > 1 && (
                <div className="flex justify-center items-center gap-2 mt-6">
                  <button
                    disabled={currentPage === 1}
                    onClick={() => setCurrentPage((p) => p - 1)}
                    className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors font-medium"
                  >
                    Previous
                  </button>

                  <div className="flex gap-1">
                    {[...Array(totalPages)].map((_, i) => (
                      <button
                        key={i}
                        onClick={() => setCurrentPage(i + 1)}
                        className={`px-4 py-2 rounded-lg font-medium transition-all ${
                          currentPage === i + 1
                            ? "bg-gradient-to-r from-purple-600 to-purple-700 text-white shadow-lg shadow-purple-600/30"
                            : "bg-slate-800 hover:bg-slate-700 text-slate-300"
                        }`}
                      >
                        {i + 1}
                      </button>
                    ))}
                  </div>

                  <button
                    disabled={currentPage === totalPages}
                    onClick={() => setCurrentPage((p) => p + 1)}
                    className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors font-medium"
                  >
                    Next
                  </button>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {selectedPolicy && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-gradient-to-b from-slate-800 to-slate-900 w-full max-w-3xl rounded-2xl shadow-2xl border border-slate-700/50 max-h-[90vh] flex flex-col">
            <div className="p-6 border-b border-slate-700/50 flex justify-between items-center flex-shrink-0">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-purple-600/20 rounded-lg">
                  <FileText className="text-purple-400" size={20} />
                </div>
                <h2 className="text-xl font-semibold text-white">Policy Details</h2>
              </div>
              <button 
                onClick={() => setSelectedPolicy(null)}
                className="p-2 hover:bg-slate-700/50 rounded-lg transition-colors"
              >
                <X className="text-gray-400 hover:text-white" size={20} />
              </button>
            </div>

            <div className="p-6 space-y-6 overflow-y-auto flex-1">
              <div className="bg-slate-800/50 rounded-xl p-5 border border-slate-700/30">
                <h3 className="text-purple-400 font-semibold text-sm uppercase tracking-wide mb-3">
                  Title
                </h3>
                <p className="text-white text-lg font-medium">{selectedPolicy.title}</p>
              </div>

              <div className="bg-slate-800/50 rounded-xl p-5 border border-slate-700/30">
                <h3 className="text-purple-400 font-semibold text-sm uppercase tracking-wide mb-3">
                  Content
                </h3>
                <p className="text-slate-300 leading-relaxed whitespace-pre-line">
                  {selectedPolicy.content}
                </p>
              </div>

              <div className="flex items-center gap-6 pt-4 border-t border-slate-700/30">
                <div className="flex items-center gap-2 text-sm">
                  <Calendar className="text-slate-500" size={16} />
                  <span className="text-slate-400">Created:</span>
                  <span className="text-slate-300 font-medium">
                    {formatDate(selectedPolicy.created_at)}
                  </span>
                </div>
              </div>
            </div>

            <div className="p-6 border-t border-slate-700/50 flex justify-end flex-shrink-0">
              <button
                onClick={() => setSelectedPolicy(null)}
                className="px-6 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-medium transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const formatDate = (iso) => {
  if (!iso) return "-";
  return new Date(iso).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
};