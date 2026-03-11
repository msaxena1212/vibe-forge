import React, { useEffect, useState } from "react";
import { Check, Zap, Rocket, Crown, Sparkles } from "lucide-react";
import { toast } from "react-toastify";
import { GetSubcrptions,  createRazorpayOrder, verifyRazorpayPayment } from "../services/LoginService";
import { Header } from "../pages/components/Header";
import { useNavigate } from "react-router-dom";

const planThemes = {
  FREE: {
    gradient: "from-slate-700 via-slate-600 to-slate-700",
    borderGlow: "border-slate-500/30",
    icon: Zap,
    iconBg: "bg-gradient-to-br from-slate-500/20 to-slate-600/20",
    iconColor: "text-slate-300",
    buttonStyle: "bg-slate-700 hover:bg-slate-600 border-2 border-slate-500 text-white",
    accentColor: "text-slate-400",
    glowEffect: "shadow-slate-500/20"
  },
  BASIC: {
    gradient: "from-blue-600 via-indigo-600 to-blue-700",
    borderGlow: "border-blue-400/50",
    icon: Rocket,
    iconBg: "bg-gradient-to-br from-blue-400/20 to-indigo-500/20",
    iconColor: "text-blue-300",
    buttonStyle: "bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white shadow-lg shadow-blue-500/30",
    accentColor: "text-blue-300",
    glowEffect: "shadow-blue-500/40"
  },
  PRO: {
    gradient: "from-purple-600 via-pink-600 to-purple-700",
    borderGlow: "border-purple-400/50",
    icon: Crown,
    iconBg: "bg-gradient-to-br from-purple-400/20 to-pink-500/20",
    iconColor: "text-purple-300",
    buttonStyle: "bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white shadow-lg shadow-purple-500/30",
    accentColor: "text-purple-300",
    glowEffect: "shadow-purple-500/40"
  }
};

export default function Subscriptions() {
  const navigate = useNavigate();
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchPlans = async () => {
    try {
      const res = await GetSubcrptions();
      setPlans(res.data.data || []);
    } catch (err) {
      console.error(err);
      toast.error("Failed to load subscription plans");
    } finally {
      setLoading(false);
    }
  };

  const loadRazorpay = () => {
    
  return new Promise((resolve) => {
    if (window.Razorpay) return resolve(true);

    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
};

const handlePayment = async (plan) => {
  // FREE PLAN – skip Razorpay
  if (plan.price === 0) {
    toast.success("Free plan activated");
    return;
  }

  const loaded = await loadRazorpay();
console.log("Razorpay loaded:", loaded, window.Razorpay);

  if (!loaded) {
    toast.error("Razorpay SDK failed to load");
    return;
  }

  try {
    // Create Order via SERVICE
    const res = await createRazorpayOrder({
      amount: plan.price,
      plan: plan.id,
    });

    const { order_id, key, amount } = res.data;

    // Razorpay Options
    const options = {
      key,
      amount,
      currency: "INR",
      name: "Zyno Genie",
      description: plan.name,
      order_id,

      handler: async function (response) {
        try {
          // Verify Payment via SERVICE
          await verifyRazorpayPayment({
            razorpay_order_id: response.razorpay_order_id,
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_signature: response.razorpay_signature,
          });

          toast.success("Subscription activated successfully");
          setTimeout(() => {
          navigate("/");          // 👈 change route as needed
          // navigate("/dashboard");
          // navigate("/profile");
        }, 1500); 
        } catch (err) {
          console.log(err)
          toast.error("Payment verification failed");
        }
      },

      theme: {
        color: "#7c3aed",
      },
    };

    const razorpay = new window.Razorpay(options);
    razorpay.open();

  } catch (error) {
    console.error(error);
    toast.error("Unable to initiate payment");
  }
};

  useEffect(() => {
    fetchPlans();
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950">
        <div className="text-center space-y-4">
          <div className="animate-spin rounded-full h-16 w-16 border-4 border-blue-500 border-t-transparent mx-auto"></div>
          <p className="text-gray-400 text-lg">Loading amazing plans...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 text-white">
      <Header />
      
      <div className=" px-4 sm:px-6 lg:px-8">
        {/* Header Section */}
        <div className="text-center mb-8 space-y-2">
          <div className="inline-flex items-center gap-2 px-3 bg-blue-500/10 border border-blue-500/20 rounded-full mb-2">
            <Sparkles size={14} className="text-blue-400" />
            <span className="text-xs font-semibold text-blue-400">Pricing Plans</span>
          </div>
          
          <h1 className="text-3xl md:text-4xl font-bold bg-gradient-to-r from-blue-400 via-purple-400 to-pink-400 bg-clip-text text-transparent">
            Choose Your Perfect Plan
          </h1>
          
          <p className="text-sm text-gray-400 max-w-xl mx-auto">
            Unlock powerful features with flexible pricing
          </p>
        </div>

        <div className="max-w-6xl mx-auto grid gap-6 md:grid-cols-3 mb-8">
          {plans.map((plan) => {
            const theme = planThemes[plan.code] || planThemes.FREE;
            const Icon = theme.icon;
            const isPopular = plan.code === "BASIC";

            return (
              <div
                key={plan.id}
                className={`relative rounded-2xl border-2 ${theme.borderGlow} p-6 transition-all duration-300 hover:scale-105 hover:shadow-2xl bg-gradient-to-br ${theme.gradient} ${
                  isPopular ? "ring-4 ring-blue-400/30 scale-105" : ""
                } ${theme.glowEffect}`}
              >
                {isPopular && (
                  <div className="absolute -top-4 left-1/2 -translate-x-1/2 z-10">
                    <div className="bg-gradient-to-r from-blue-500 to-indigo-600 text-white text-xs font-bold px-4 py-1 rounded-full shadow-lg flex items-center gap-1">
                      <Sparkles size={12} />
                      MOST POPULAR
                    </div>
                  </div>
                )}

                <div className={`inline-flex p-3 rounded-xl ${theme.iconBg} mb-4 backdrop-blur-sm`}>
                  <Icon size={28} className={theme.iconColor} />
                </div>

                <h3 className="text-xl font-bold mb-2 text-white">
                  {plan.name}
                </h3>

                <div className="flex items-center gap-2 mb-4">
                  <span className={`inline-block text-xs font-semibold ${theme.iconBg} ${theme.iconColor} px-2 py-1 rounded-full backdrop-blur-sm`}>
                    {plan.is_active ? "✓ Active" : "Inactive"}
                  </span>
                  <span className={`inline-block text-xs font-semibold ${theme.iconBg} ${theme.iconColor} px-2 py-1 rounded-full backdrop-blur-sm`}>
                    {plan.code}
                  </span>
                </div>
                <div className="mb-4">
                  <div className="flex items-baseline gap-2">
                    <span className="text-4xl font-bold text-white tracking-tight">
                      ₹{plan.price}
                    </span>
                  </div>
                  <p className="text-gray-200 text-sm mt-1 font-medium">
                    Valid for {plan.duration_days} days
                  </p>
                </div>

                <div className="h-px bg-white/20 mb-4"></div>

                <div className="space-y-2 mb-6">
                  <div className="flex items-center gap-2 text-gray-100">
                    <div className="flex-shrink-0 w-5 h-5 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center">
                      <Check size={12} className="text-white font-bold" />
                    </div>
                    <span className="font-semibold text-sm">
                      {plan.credits} Premium Credits
                    </span>
                  </div>

                  <div className="flex items-center gap-2 text-gray-100">
                    <div className="flex-shrink-0 w-5 h-5 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center">
                      <Check size={12} className="text-white font-bold" />
                    </div>
                    <span className="font-semibold text-sm">
                      {plan.duration_days} Days Access
                    </span>
                  </div>

                  {plan.features && plan.features.map((feature, index) => (
                    <div key={index} className="flex items-center gap-2 text-gray-100">
                      <div className="flex-shrink-0 w-5 h-5 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center">
                        <Check size={12} className="text-white font-bold" />
                      </div>
                      <span className="font-semibold text-sm">
                        {feature.feature}
                      </span>
                    </div>
                  ))}

                  <div className="flex items-center gap-2 text-gray-100">
                    <div className="flex-shrink-0 w-5 h-5 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center">
                      <Check size={12} className="text-white font-bold" />
                    </div>
                    <span className="font-semibold text-sm">
                      Priority Support
                    </span>
                  </div>
                </div>

           <button
              onClick={() => handlePayment(plan)}
              className={`w-full py-3 rounded-xl font-bold text-sm transition-all ${theme.buttonStyle}`}
            >
              {plan.price === 0 ? "Start Free Trial" : "Get Started Now"}
            </button>

                <p className="text-center text-gray-200 text-xs mt-3">
                  {plan.price === 0 ? "No credit card required" : "Cancel anytime"}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}