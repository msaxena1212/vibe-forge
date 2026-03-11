import React, { useEffect, useState } from "react";
import { Plus, Check } from "lucide-react";
import { toast } from "react-toastify";

import { AdminHeader } from "../Admin/adminHeader";
import AdminSidebar from "../Admin/adminSidebar";
import {
  GetPlanFeatures,
  CreatePlanFeatures,
  GetPlans,
} from "../../services/LoginService";

export default function PlanFeatures() {
  const [features, setFeatures] = useState([]);
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showModal, setShowModal] = useState(false);

  const [form, setForm] = useState({
    plan: "",
    feature: "",
  });

  const fetchPlans = async () => {
    try {
      const res = await GetPlans();
      setPlans(res.data || []);
    } catch (err) {
      console.error(err);
      toast.error("Failed to load plans");
    }
  };

  const fetchFeatures = async () => {
    try {
      setLoading(true);
      const res = await GetPlanFeatures();
      setFeatures(res.data || []);
    } catch (err) {
      console.error(err);
      toast.error("Failed to load plan features");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPlans();
    fetchFeatures();
  }, []);

  const groupedFeatures = (planId) =>
    features.filter((f) => f.plan === planId);

  const handleCreateFeature = async () => {
    if (!form.plan || !form.feature.trim()) {
      toast.error("Plan and feature are required");
      return;
    }

    try {
      await CreatePlanFeatures({
        plan: form.plan,  
        feature: form.feature,
      });

      toast.success("Feature added successfully");
      setForm({ plan: "", feature: "" });
      setShowModal(false);
      fetchFeatures();
    } catch (err) {
      console.error(err);
      toast.error("Failed to add feature");
    }
  };

  return (
    <div className="min-h-screen flex bg-slate-950 text-white">
      <AdminSidebar />

      <div className="flex-1 flex flex-col ml-64 bg-slate-950">
        <AdminHeader />

        <main className="p-6 pt-10 space-y-8 max-w-7xl w-full mx-auto">
          {/* Header */}
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-3xl font-bold">Plan Features</h2>
              <p className="text-gray-400">
                Manage features available in each plan
              </p>
            </div>

            <button
              onClick={() => setShowModal(true)}
              className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 px-4 py-2 rounded-xl"
            >
              <Plus size={18} />
              Add Feature
            </button>
          </div>

          {/* Content */}
          {loading ? (
            <p className="text-center text-gray-400">Loading features...</p>
          ) : (
            <div className="grid md:grid-cols-3 gap-6">
              {plans.map((plan) => (
                <div
                  key={plan.id}
                  className={`rounded-2xl border p-6 ${
                    plan.code === "BASIC"
                      ? "border-blue-500 scale-105"
                      : "border-gray-700"
                  }`}
                >
                  {plan.code === "BASIC" && (
                    <span className="inline-block mb-3 text-xs font-semibold text-blue-600 bg-blue-100 px-3 py-1 rounded-full">
                      Most Popular
                    </span>
                  )}

                  <h3 className="text-xl font-semibold mb-4">
                    {plan.name}
                  </h3>

                  {groupedFeatures(plan.id).length === 0 ? (
                    <p className="text-gray-400 text-sm">
                      No features added yet
                    </p>
                  ) : (
                    <ul className="space-y-3">
                      {groupedFeatures(plan.id).map((item) => (
                        <li
                          key={item.id}
                          className="flex items-start gap-2 text-gray-300"
                        >
                          <Check size={16} className="text-green-500 mt-1" />
                          <span>{item.feature}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          )}
        </main>
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
          <div className="bg-slate-900 p-6 rounded-2xl w-full max-w-md space-y-4">
            <h3 className="text-xl font-semibold">Add Plan Feature</h3>
          <select
            className="w-full p-2 rounded bg-slate-800 border border-gray-700"
            value={form.plan}
            onChange={(e) =>
                setForm({ ...form, plan: Number(e.target.value) })
            }
            >
            <option value="">Select Plan</option>
            {plans.map((plan) => (
                <option key={plan.id} value={plan.id}>
                {plan.name}
                </option>
            ))}
            </select>

            {/* Feature Input */}
            <textarea
              placeholder="Feature description"
              className="w-full p-2 rounded bg-slate-800 border border-gray-700"
              value={form.feature}
              onChange={(e) =>
                setForm({ ...form, feature: e.target.value })
              }
              rows={3}
            />

            <div className="flex justify-end gap-3 pt-4">
              <button
                onClick={() => setShowModal(false)}
                className="px-4 py-2 border border-gray-600 rounded-xl"
              >
                Cancel
              </button>
              <button
                onClick={handleCreateFeature}
                className="px-4 py-2 bg-blue-600 rounded-xl hover:bg-blue-700"
              >
                Add Feature
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
