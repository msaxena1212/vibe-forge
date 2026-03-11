import React, { useEffect, useState } from "react";
import { Check, Plus, X, Zap, Crown, Rocket } from "lucide-react";
import { toast } from "react-toastify";
import { useFormik } from "formik";
import * as Yup from "yup";
import { MagicWandIcon } from "../../pages/components/Icons";
import { AdminHeader } from "../Admin/adminHeader";
import AdminSidebar from "../Admin/adminSidebar";
import { CreatePlans, GetPlans, UpdatedPlans } from "../../services/LoginService";

const validationSchema = Yup.object({
  code: Yup.string().required("Plan code is required"),
  name: Yup.string().required("Plan name is required"),
  price: Yup.number()
    .min(0, "Price cannot be negative")
    .required("Price is required"),
  credits: Yup.number()
    .min(1, "Credits must be at least 1")
    .required("Credits are required"),
  duration_days: Yup.number()
    .min(1, "Duration must be at least 1 day")
    .required("Duration is required"),
  is_active: Yup.boolean().required("Status is required"),
});

const planThemes = {
  FREE: {
    gradient: "from-slate-600 to-slate-700",
    border: "border-slate-500/50",
    icon: Zap,
    iconBg: "bg-slate-500/20",
    iconColor: "text-slate-300",
    badge: "bg-slate-500/20 text-slate-300",
    button: "bg-slate-700 hover:bg-slate-600 border-slate-500"
  },
  BASIC: {
    gradient: "from-blue-600 to-indigo-700",
    border: "border-blue-500/50",
    icon: Rocket,
    iconBg: "bg-blue-500/20",
    iconColor: "text-blue-300",
    badge: "bg-blue-500/20 text-blue-300",
    button: "bg-blue-600 hover:bg-blue-700 border-blue-500"
  },
  PRO: {
    gradient: "from-purple-600 to-pink-600",
    border: "border-purple-500/50",
    icon: Crown,
    iconBg: "bg-purple-500/20",
    iconColor: "text-purple-300",
    badge: "bg-purple-500/20 text-purple-300",
    button: "bg-purple-600 hover:bg-purple-700 border-purple-500"
  }
};

export default function Plans() {
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState(null);


  const fetchPlans = async () => {
    try {
      setLoading(true);
      const res = await GetPlans();
      setPlans(res.data || []);
    } catch (err) {
      console.error(err);
      toast.error("Failed to fetch plans");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPlans();
  }, []);

const formik = useFormik({
  enableReinitialize: true,
  initialValues: {
    code: selectedPlan?.code || "",
    name: selectedPlan?.name || "",
    price: selectedPlan?.price || "",
    credits: selectedPlan?.credits || "",
    duration_days: selectedPlan?.duration_days || "",
    is_active: selectedPlan?.is_active ?? true,
  },
  validationSchema,
    onSubmit: async (values, { resetForm, setFieldError, setSubmitting }) => {
      try {
        if (isEdit) {
          await UpdatedPlans(selectedPlan.id, values);
          toast.success("Plan updated successfully");
        } else {
          await CreatePlans(values);
          toast.success("Plan created successfully");
        }

        resetForm();
        setShowForm(false);
        setSelectedPlan(null);
        fetchPlans();
      } catch (err) {
        const data = err?.response?.data;

        if (data?.code?.length) {
          setFieldError("code", data.code[0]);
          toast.error(data.code[0]);
        } else if (data?.detail) {
          toast.error(data.detail);
        } else {
          toast.error("Something went wrong");
        }
      } finally {
        setSubmitting(false);
      }
    },
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    formik.handleSubmit();
  };

  return (
    <div className="min-h-screen flex bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 text-white">
      <AdminSidebar />

      <div className="flex-1 flex flex-col ml-64">
        <AdminHeader />

        <main className="p-8 pt-12 space-y-10 max-w-7xl w-full mx-auto">
          {/* Header */}
          <div className="flex items-center justify-between">
            <div className="space-y-2">
              <h2 className="text-4xl font-bold bg-gradient-to-r from-blue-400 to-purple-500 bg-clip-text text-transparent">
                Subscription Plans
              </h2>
              <p className="text-gray-400 text-lg">
                Manage your pricing tiers and subscription offerings
              </p>
            </div>

            <button
              onClick={() => {
                setIsEdit(false);
                setSelectedPlan(null);
                setShowForm(true);
              }}
              className="flex items-center gap-2 bg-gradient-to-r from-blue-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 px-6 py-3 rounded-xl shadow-lg hover:shadow-purple-500/50 transition-all hover:scale-105"
            >
              <Plus size={20} />
              <span className="font-semibold">Add New Plan</span>
            </button>
          </div>

          {/* Plans Grid */}
          {loading ? (
            <div className="flex items-center justify-center py-20">
              <div className="animate-spin rounded-full h-12 w-12 border-4 border-blue-500 border-t-transparent"></div>
            </div>
          ) : plans.length === 0 ? (
            <div className="text-center py-20 bg-slate-900/50 rounded-2xl border border-slate-800">
              <p className="text-gray-400 text-lg">
                No plans found. Create your first plan to get started.
              </p>
            </div>
          ) : (
            <div className="grid gap-8 md:grid-cols-3">
              {plans.map((plan) => {
                const theme = planThemes[plan.code] || planThemes.FREE;
                const Icon = theme.icon;
                const isPopular = plan.code === "BASIC";

                return (
                  <div
                    key={plan.code}
                    className={`relative rounded-3xl border-2 ${theme.border} p-8 transition-all hover:shadow-2xl hover:scale-105 bg-gradient-to-br ${theme.gradient} ${
                      isPopular ? "ring-4 ring-blue-500/30 scale-105" : ""
                    }`}
                  >
                    {/* Popular Badge */}
                    {isPopular && (
                      <div className="absolute -top-4 left-1/2 -translate-x-1/2">
                        <span className="inline-block text-xs font-bold text-white bg-gradient-to-r from-blue-500 to-indigo-600 px-4 py-2 rounded-full shadow-lg">
                          ⭐ MOST POPULAR
                        </span>
                      </div>
                    )}

                    <div className={`inline-flex p-4 rounded-2xl ${theme.iconBg} mb-6`}>
                      <Icon size={32} className={theme.iconColor} />
                    </div>

                    <h3 className="text-2xl font-bold mb-2 text-white">
                      {plan.name}
                    </h3>

                    <span className={`inline-block text-xs font-semibold ${theme.badge} px-3 py-1 rounded-full mb-6`}>
                      {plan.is_active ? "Active" : "Inactive"}
                    </span>

                    <div className="mb-8">
                      <div className="flex items-baseline gap-2">
                        <span className="text-5xl font-bold text-white">
                          ₹{plan.price}
                        </span>
                      </div>
                      <p className="text-gray-200 text-sm mt-2">
                        per {plan.duration_days} days
                      </p>
                    </div>

                    <ul className="space-y-4 mb-8">
                      <li className="flex items-center gap-3 text-gray-100">
                        <div className="flex-shrink-0 w-6 h-6 rounded-full bg-white/20 flex items-center justify-center">
                          <Check size={14} className="text-white" />
                        </div>
                        <span className="font-medium">{plan.credits} Credits</span>
                      </li>
                      <li className="flex items-center gap-3 text-gray-100">
                        <div className="flex-shrink-0 w-6 h-6 rounded-full bg-white/20 flex items-center justify-center">
                          <Check size={14} className="text-white" />
                        </div>
                        <span className="font-medium">
                          {plan.duration_days} days validity
                        </span>
                      </li>
                      <li className="flex items-center gap-3 text-gray-100">
                        <div className="flex-shrink-0 w-6 h-6 rounded-full bg-white/20 flex items-center justify-center">
                          <Check size={14} className="text-white" />
                        </div>
                        <span className="font-medium">Premium Support</span>
                      </li>
                    </ul>

                <button
                  onClick={() => {
                    setIsEdit(true);
                    setSelectedPlan(plan);
                    setShowForm(true);
                  }}
                  className={`w-full border-2 ${theme.button} py-3 rounded-xl font-semibold`}
                >
                  Manage Plan
                </button>
                  </div>
                );
              })}
            </div>
          )}
        </main>
      </div>

      {showForm && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-gradient-to-br from-slate-900 to-slate-800 p-8 rounded-3xl w-full max-w-lg space-y-5 border border-slate-700 shadow-2xl">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-2xl font-bold text-white">{isEdit ?"update plan":"Create New Plan"}</h3>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="text-gray-400 hover:text-white transition-colors"
              >
                <X size={24} />
              </button>
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-300 mb-2">
                Plan Type
              </label>
              <select
                name="code"
                value={formik.values.code}
                onChange={formik.handleChange}
                className="w-full p-3 rounded-xl bg-slate-800 border border-slate-600 text-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
              >
                <option value="">Select Plan Type</option>
                <option value="FREE">Free</option>
                <option value="BASIC">Basic</option>
                <option value="PRO">Pro</option>
              </select>
              {formik.touched.code && formik.errors.code && (
                <p className="text-red-400 text-sm mt-1">{formik.errors.code}</p>
              )}
            </div>

            <div>
              <label className="block text-sm font-semibold text-gray-300 mb-2">
                Plan Name
              </label>
              <input
                name="name"
                placeholder="e.g., Premium Plan"
                className="w-full p-3 rounded-xl bg-slate-800 border border-slate-600 text-white placeholder-gray-500 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
                value={formik.values.name}
                onChange={formik.handleChange}
              />
              {formik.touched.name && formik.errors.name && (
                <p className="text-red-400 text-sm mt-1">{formik.errors.name}</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-gray-300 mb-2">
                  Price (₹)
                </label>
                <input
                  type="number"
                  name="price"
                  placeholder="999"
                  className="w-full p-3 rounded-xl bg-slate-800 border border-slate-600 text-white placeholder-gray-500 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
                  value={formik.values.price}
                  onChange={formik.handleChange}
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-300 mb-2">
                  Credits
                </label>
                <input
                  type="number"
                  name="credits"
                  placeholder="100"
                  className="w-full p-3 rounded-xl bg-slate-800 border border-slate-600 text-white placeholder-gray-500 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
                  value={formik.values.credits}
                  onChange={formik.handleChange}
                />
              </div>
            </div>

             <div className="grid grid-cols-2 gap-4">
                <div>
              <label className="block text-sm font-semibold text-gray-300 mb-2">
                Duration (days)
              </label>
              <input
                type="number"
                name="duration_days"
                placeholder="30"
                className="w-full p-3 rounded-xl bg-slate-800 border border-slate-600 text-white placeholder-gray-500 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
                value={formik.values.duration_days}
                onChange={formik.handleChange}
              />
              </div>
               <div className="mb-2">
              <label className="block text-sm font-semibold text-gray-300 mb-2">
                Status
              </label>
              <select
                name="is_active"
                value={formik.values.is_active}
                onChange={(e) =>
                  formik.setFieldValue("is_active", e.target.value === "true")
                }
                className="w-full p-3 rounded-xl bg-slate-800 border border-slate-600 text-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
              >
                <option value="true">Active</option>
                <option value="false">Inactive</option>
              </select>
            </div>
            </div>

            <div className="flex justify-end gap-4 pt-6">
            <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-6 py-3 border-2 border-slate-600 rounded-xl
                        font-semibold text-gray-300
                        hover:bg-slate-700 transition-all"
            >
                Cancel
            </button>

            {/* Create */}
            <button
                onClick={handleSubmit}
                disabled={formik.isSubmitting}
                className="px-6 py-3 rounded-xl font-semibold text-white
                        bg-gradient-to-r from-purple-600 to-pink-600
                        hover:from-purple-700 hover:to-pink-700
                        shadow-lg shadow-purple-500/25
                        transition-all duration-300
                        flex items-center justify-center gap-3
                        disabled:opacity-50 disabled:cursor-not-allowed"
            >
               {formik.isSubmitting ? (
                  <span className="animate-pulse">
                    {isEdit ? "Updating..." : "Creating..."}
                  </span>
                ) : (
                  isEdit ? "Update Plan" : "Create Plan"
                )}
            </button>
            </div>

          </div>
        </div>
      )}
    </div>
  );
}