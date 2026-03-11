import React, { useEffect, useState } from "react";
import { Crown, Layers, Zap, ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { GetCurrentPlanStatus } from "../services/LoginService";

const planGradients = {
  FREE: "bg-gradient-to-r from-gray-500 to-gray-700",
  BASIC: "bg-gradient-to-r from-blue-500 to-blue-700",
  PRO: "bg-gradient-to-r from-yellow-400 to-yellow-600",
};

const planIcons = {
  FREE: <Zap className="w-6 h-6 text-white" />,
  BASIC: <Layers className="w-6 h-6 text-white" />,
  PRO: <Crown className="w-6 h-6 text-white" />,
};

const CurrentPlan = () => {
  const [planData, setPlanData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    const fetchPlan = async () => {
      try {
        const res = await GetCurrentPlanStatus();
        setPlanData(res.data);
      } catch (err) {
        console.error(err);
        setError("Failed to load plan data");
      } finally {
        setLoading(false);
      }
    };
    fetchPlan();
  }, []);

  if (loading) return <p className="text-white text-center mt-10">Loading...</p>;
  if (error) return <p className="text-red-500 text-center mt-10">{error}</p>;

  return (
    <div className="min-h-screen bg-gray-900 flex items-center justify-center p-4 relative">
      
      {/* 🔙 Back Button */}
      <button
        onClick={() => navigate(-1)}
        className="absolute top-6 left-6 flex items-center gap-2 text-white/80 hover:text-white transition"
      >
        <ArrowLeft size={20} />
        <span className="text-sm font-medium">Back</span>
      </button>

      <div
        className={`max-w-sm w-full rounded-xl shadow-lg p-6 border border-gray-700 ${planGradients[planData.plan]}`}
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            {planIcons[planData.plan]}
            <h2 className="text-white text-xl font-semibold">
              {planData.plan_name} Plan
            </h2>
          </div>
          {planData.is_subscription_active && (
            <span className="px-3 py-1 bg-white/20 text-white text-sm font-medium rounded-full">
              Active
            </span>
          )}
        </div>

        {/* Plan stats */}
        <div className="grid grid-cols-2 gap-4 text-white">
          <div>
            <p className="text-sm">Current Credits</p>
            <p className="text-lg font-semibold">{planData.current_credits}</p>
          </div>
          <div>
            <p className="text-sm">Total Received</p>
            <p className="text-lg font-semibold">
              {planData.total_credits_received}
            </p>
          </div>
          <div>
            <p className="text-sm">Credits Used</p>
            <p className="text-lg font-semibold">
              {planData.total_credits_used}
            </p>
          </div>
          <div>
            <p className="text-sm">Days Left</p>
            <p className="text-lg font-semibold">{planData.days_left}</p>
          </div>
        </div>

        {/* Expiry date */}
        <div className="mt-4 text-white/80 text-sm">
          <p>Credits Expiry Date:</p>
          <p className="font-medium">
            {new Date(planData.credits_expiry_date).toLocaleDateString()}
          </p>
        </div>

        {/* Upgrade button */}
        <button
          onClick={() => navigate("/plans")}
          className="mt-6 w-full py-2 rounded-lg bg-white text-gray-900 font-semibold hover:bg-gray-100 transition-colors"
        >
          {planData.plan === "PRO" ? "Manage Plan" : "Upgrade / Buy Plan"}
        </button>
      </div>
    </div>
  );
};

export default CurrentPlan;
