import React, { useEffect, useState } from "react";
import { CreateFAQ, GetFAQ, UpdateFAQ } from "../../services/LoginService";
import { toast } from "react-toastify";
import { Plus, Edit, X, Save } from "lucide-react";
import { AdminHeader } from "../Admin/adminHeader";
import AdminSidebar from "../Admin/adminSidebar";
import { useFormik } from "formik";
import * as Yup from "yup";

export default function FAQ() {
  const [faqs, setFaqs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [openModal, setOpenModal] = useState(false);
  const [editingFAQ, setEditingFAQ] = useState(null);
  
  const fetchFAQs = async () => {
    try {
      const res = await GetFAQ();
      setFaqs(res.data || []);
    } catch (err) {
      console.log(err);
      toast.error("Failed to load FAQs");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFAQs();
  }, []);

  const formik = useFormik({
    enableReinitialize: true,
    initialValues: {
      question: editingFAQ?.question || "",
      answer: editingFAQ?.answer || "",
      order: editingFAQ?.order || 0,
      is_active: editingFAQ?.is_active ?? true,
    },
    validationSchema: Yup.object({
      question: Yup.string()
        .required("Question is required")
        .max(255, "Max 255 characters"),
      answer: Yup.string().required("Answer is required"),
      order: Yup.number().min(0, "Order must be positive"),
    }),
    onSubmit: async (values, { resetForm }) => {
      try {
        if (editingFAQ) {
          await UpdateFAQ(editingFAQ.id, values);
          toast.success("FAQ updated successfully");
        } else {
          await CreateFAQ(values);
          toast.success("FAQ created successfully");
        }

        resetForm();
        setOpenModal(false);
        setEditingFAQ(null);
        fetchFAQs();
      } catch (err) {
        console.log(err);
        toast.error("Operation failed");
      }
    },
  });

  const openCreate = () => {
    setEditingFAQ(null);
    setOpenModal(true);
  };

  const openEdit = (faq) => {
    setEditingFAQ(faq);
    setOpenModal(true);
  };

  return (
    <div className="min-h-screen flex bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950">
      <AdminSidebar />

      <div className="flex-1 flex flex-col ml-64">
        <AdminHeader />

        <main className="p-6 pt-10 space-y-8 max-w-7xl w-full mx-auto">
          {/* Header */}
          <div className="flex justify-between items-center">
            <div>
              <h1 className="text-3xl font-bold bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-transparent">
                FAQ Management
              </h1>
              <p className="text-slate-400 mt-2">
                Manage frequently asked questions
              </p>
            </div>

            <button
              onClick={openCreate}
              className="flex items-center gap-2 px-5 py-2 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-lg shadow-lg"
            >
              <Plus size={18} />
              Add FAQ
            </button>
          </div>

          {/* Table */}
          {loading ? (
            <div className="flex justify-center py-20">
              <div className="w-14 h-14 border-4 border-purple-500/30 border-t-purple-500 rounded-full animate-spin" />
            </div>
          ) : (
            <div className="bg-gradient-to-br from-slate-900/50 to-slate-800/50 rounded-2xl border border-slate-700/50 overflow-hidden">
              <table className="w-full">
                <thead className="bg-slate-800/80 border-b border-slate-700/50">
                  <tr>
                    <th className="px-6 py-4 text-left text-slate-300">Order</th>
                    <th className="px-6 py-4 text-left text-slate-300">Question</th>
                    <th className="px-6 py-4 text-left text-slate-300">Status</th>
                    <th className="px-6 py-4 text-left text-slate-300">Action</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-700/30">
                  {faqs.map((faq, i) => (
                    <tr
                      key={faq.id}
                      className="hover:bg-slate-800/40 transition"
                      style={{ animation: `fadeIn 0.3s ease ${i * 0.05}s both` }}
                    >
                      <td className="px-6 py-4 text-slate-400">{faq.order}</td>
                      <td className="px-6 py-4 text-slate-300 line-clamp-2">
                        {faq.question}
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={`px-4 py-1.5 rounded-full text-xs ${
                            faq.is_active
                              ? "bg-emerald-500/20 text-emerald-400"
                              : "bg-red-500/20 text-red-400"
                          }`}
                        >
                          {faq.is_active ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <button
                          onClick={() => openEdit(faq)}
                          className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg"
                        >
                          <Edit size={16} />
                          Edit
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </main>
      </div>

      {/* Modal */}
      {openModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50">
          <form
            onSubmit={formik.handleSubmit}
            className="bg-gradient-to-br from-slate-900 to-slate-800 border border-slate-700/50 rounded-xl w-full max-w-lg shadow-2xl animate-scaleIn"
          >
            <div className="p-4 border-b border-slate-700/50 flex justify-between">
              <h2 className="text-lg font-bold text-purple-400">
                {editingFAQ ? "Update FAQ" : "Create FAQ"}
              </h2>
              <button type="button" onClick={() => setOpenModal(false)}>
                <X className="text-slate-400" />
              </button>
            </div>

            <div className="p-4 space-y-4">
              <div>
                <input
                  name="question"
                  onChange={formik.handleChange}
                  value={formik.values.question}
                  placeholder="Question"
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2.5 text-slate-300"
                />
                {formik.touched.question && formik.errors.question && (
                  <p className="text-red-400 text-xs mt-1">
                    {formik.errors.question}
                  </p>
                )}
              </div>

              <div>
                <textarea
                  name="answer"
                  rows={4}
                  onChange={formik.handleChange}
                  value={formik.values.answer}
                  placeholder="Answer"
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2.5 text-slate-300"
                />
                {formik.touched.answer && formik.errors.answer && (
                  <p className="text-red-400 text-xs mt-1">
                    {formik.errors.answer}
                  </p>
                )}
              </div>

              <div className="flex gap-4">
                <input
                  type="number"
                  name="order"
                  onChange={formik.handleChange}
                  value={formik.values.order}
                  className="bg-slate-800 border border-slate-700 rounded-lg p-2.5 text-slate-300 w-32"
                />

                <label className="flex items-center gap-2 text-slate-300">
                  <input
                    type="checkbox"
                    name="is_active"
                    checked={formik.values.is_active}
                    onChange={formik.handleChange}
                  />
                  Active
                </label>
              </div>
            </div>

            <div className="p-4 border-t border-slate-700/50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setOpenModal(false)}
                className="px-4 py-2 bg-slate-800 text-slate-300 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-lg flex items-center gap-2"
              >
                <Save size={14} />
                Save
              </button>
            </div>
          </form>
        </div>
      )}

      <style>{`
        .line-clamp-2 {
          display: -webkit-box;
          -webkit-line-clamp: 2;
          -webkit-box-orient: vertical;
          overflow: hidden;
        }
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .animate-scaleIn {
          animation: scaleIn 0.2s ease-out;
        }
        @keyframes scaleIn {
          from { opacity: 0; transform: scale(0.95); }
          to { opacity: 1; transform: scale(1); }
        }
      `}</style>
    </div>
  );
}
