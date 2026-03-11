import React, { useState, useEffect } from "react";
import { MagicWandIcon } from "./Icons";
import { useNavigate, Link } from "react-router-dom";
import { TOKEN, generate_refferal } from "../../services/LoginService";
import { LogOut, Sparkles, X, TrendingUp, Calendar, Clock, Settings, HelpCircle, Gift, Crown } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { TokenUsageChart } from "../components/TokenUsageChart";

export const Header = () => {
  const navigate = useNavigate();
  const { logout } = useAuth();
  const [tokenData, setTokenData] = useState(null);
  const [showPopup, setShowPopup] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [showReferralModal, setShowReferralModal] = useState(false);
  const [referralCode, setReferralCode] = useState("");
  const [referralLoading, setReferralLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const { user } = useAuth();
  const [showProfileModal, setShowProfileModal] = useState(false);

  const firstLetter = user?.first_name?.charAt(0)?.toUpperCase() || "";
  const lastLetter = user?.last_name?.charAt(0)?.toUpperCase() || "";
  const todayUsed = tokenData?.today?.tokens_used ?? 0;
  const todayRemaining = tokenData?.today?.remaining_tokens ?? 0;


  useEffect(() => {
    const fetchTokenData = async () => {
      if (!localStorage.getItem("accessToken")) return;
      try {
        const response = await TOKEN();
        setTokenData(response.data);
      } catch (error) {
        if (error?.response?.status !== 401) {
          console.error("Token API Error:", error);
        }
      }
    };

    fetchTokenData();
  }, []);

  const handleTokenClick = async () => {
    setShowProfileModal(false);
    if (showPopup) {
      setShowPopup(false);
      return;
    }

    setIsLoading(true);
    try {
      const response = await TOKEN();
      setTokenData(response.data);
      setShowPopup(true);
    } catch (error) {
      console.error("Token API Error:", error);
      alert("Failed to load token usage.");
    } finally {
      setIsLoading(false);
    }
  };


  const handleReferralClick = async () => {
    setShowProfileModal(false);
    setShowReferralModal(true);
    setReferralLoading(true);
    setCopied(false);

    try {
      const res = await generate_refferal();
      setReferralCode(res?.data?.referral_code || "");
    } catch (error) {
      console.error("Generate referral code error:", error);
      alert("Failed to generate referral code");
    } finally {
      setReferralLoading(false);
    }
  };
  const handleLogout = () => {
    logout();
    navigate("/", { replace: true });
  };

  const getWeeklyTotal = () => {
    return tokenData?.weekly?.reduce(
      (total, item) => total + (item.tokens_used || 0),
      0
    ) || 0;
  };

  const getMonthlyTotal = () => {
    return tokenData?.monthly?.reduce(
      (total, item) => total + (item.tokens_used || 0),
      0
    ) || 0;
  };

  const getAllTimeTotal = () => {
    return tokenData?.all_time?.reduce(
      (total, item) => total + (item.tokens_used || 0),
      0
    ) || 0;
  };


  return (
    <>
      <header className="relative flex justify-between items-center p-4 lg:px-6 sticky top-0 z-20 h-[80px]">
        {/* LEFT SIDE – LOGO */}
        <div className="flex items-center gap-3">
          <Link to="/" className="relative cursor-pointer">
            <MagicWandIcon className="text-white relative z-10" />
          </Link>
        </div>

        {/* RIGHT SIDE - Profile Avatar Only */}
        <div className="flex items-center gap-3">
          <button
            
            onClick={() => setShowProfileModal(true)}
            className="w-10 h-10 rounded-full bg-gradient-to-r from-purple-600 to-pink-600 
                      flex items-center justify-center text-white font-bold text-sm 
                      hover:shadow-lg hover:shadow-purple-500/40 transition-all"
          >
              {(firstLetter && lastLetter)
              ? `${firstLetter}${lastLetter}`
              : "A"}
          </button>
        </div>
      </header>

      {/* Profile Modal */}
      {showProfileModal && (
        <>
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-sm z-40 animate-fadeIn"
            onClick={() => setShowProfileModal(false)}
          ></div>

          <div className="fixed top-20 right-4 lg:right-6 w-full max-w-xs bg-white/10 backdrop-blur-xl border border-white/20 rounded-2xl shadow-2xl z-50 animate-slideDown">
            {/* Header */}
            <div className="flex items-center justify-between p-6 border-b border-white/10">
              <h2 className="text-xl font-bold text-white">Profile</h2>
              <button
                onClick={() => setShowProfileModal(false)}
                className="p-2 hover:bg-white/10 rounded-lg transition-colors"
              >
                <X className="w-5 h-5 text-gray-400 hover:text-white" />
              </button>
            </div>

            {/* Token Display */}
            <div className="px-6 py-4 border-b border-white/10">
              <div className="flex items-center justify-between bg-gradient-to-r from-purple-500/20 to-pink-500/20 px-4 py-3 rounded-lg border border-purple-500/30">
                <TokenUsageChart
                  usedTokens={todayUsed}
                  remainingTokens={todayRemaining}
                />
              </div>
            </div>

            {/* Menu Options */}
            <div className="p-4">
              <button
                onClick={() => {
                  navigate("/settings");
                }}
                className="w-full flex items-center gap-3 p-3 hover:bg-white/10 rounded-lg transition-colors text-left"
              >
                <Settings className="w-5 h-5 text-gray-400" />
                <span className="text-white font-medium">Settings</span>
              </button>

              <button
                onClick={() => {
                  navigate("/history");
                }}
                className="w-full flex items-center gap-3 p-3 hover:bg-white/10 rounded-lg transition-colors text-left"
              >
                <Clock className="w-5 h-5 text-gray-400" />
                <span className="text-white font-medium">History</span>
              </button>

              <button
                onClick={handleReferralClick}
                className="w-full flex items-center gap-3 p-3 hover:bg-white/10 rounded-lg transition-colors text-left"
              >
                <Gift className="w-5 h-5 text-gray-400" />
                <span className="text-white font-medium">Referral Code</span>
              </button>

              <button
                onClick={() => {
                  navigate("/help");
                }}
                className="w-full flex items-center gap-3 p-3 hover:bg-white/10 rounded-lg transition-colors text-left"
              >
                <HelpCircle className="w-5 h-5 text-gray-400" />
                <span className="text-white font-medium">Help</span>
              </button>


              <button
                onClick={() => {
                  navigate("/current-plan");
                }}
                className="w-full flex items-center gap-3 p-3 hover:bg-white/10 rounded-lg transition-colors text-left"
              >
                <Crown className="w-5 h-5 text-gray-400" />
                <span className="text-white font-medium">Current Plans</span>
              </button>

              <button
                onClick={() => {
                  navigate("/plans");
                }}
                className="w-full flex items-center gap-3 p-3 hover:bg-white/10 rounded-lg transition-colors text-left"
              >
                <HelpCircle className="w-5 h-5 text-gray-400" />
                <span className="text-white font-medium">Subcriptions</span>
              </button>
              <button
                onClick={handleTokenClick}
                disabled={isLoading}
                className="w-full flex items-center gap-3 p-3 hover:bg-white/10 rounded-lg transition-colors text-left disabled:opacity-50"
              >
                <TrendingUp className="w-5 h-5 text-gray-400" />
                <span className="text-white font-medium">Usage</span>
                {isLoading && (
                  <div className="ml-auto h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                )}
              </button>

              <button
                onClick={handleLogout}
                className="w-full flex items-center gap-3 p-3 hover:bg-red-500/10 rounded-lg transition-colors text-left mt-2 border-t border-white/10 pt-4"
              >
                <LogOut className="w-5 h-5 text-red-400" />
                <span className="text-red-400 font-medium">Logout</span>
              </button>
            </div>
          </div>
        </>
      )}

      {/* Token Usage Popup */}
      {showPopup && tokenData && (
        <>
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-sm z-40 animate-fadeIn"
            onClick={() => setShowPopup(false)}
          ></div>

          <div className="fixed top-20 right-4 lg:right-6 w-full max-w-md bg-white/10 backdrop-blur-xl border border-white/20 rounded-2xl shadow-2xl z-50 animate-slideDown">
            <div className="flex items-center justify-between p-6 border-b border-white/10">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-gradient-to-r from-purple-600 to-pink-600 rounded-lg">
                  <TrendingUp className="w-5 h-5 text-white" />
                </div>
                <h2 className="text-xl font-bold text-white">Token Usage</h2>
              </div>
              <button
                onClick={() => setShowPopup(false)}
                className="p-2 hover:bg-white/10 rounded-lg transition-colors"
              >
                <X className="w-5 h-5 text-gray-400 hover:text-white" />
              </button>
            </div>

            {/* Content */}
            <div className="p-6 max-h-[70vh] overflow-y-auto custom-scrollbar">
              {/* Today */}
              <div className="bg-gradient-to-r from-purple-500/20 to-pink-500/20 border border-purple-500/30 rounded-xl p-4 mb-4">
                <div className="flex items-center gap-2 mb-3">
                  <Clock className="w-5 h-5 text-purple-400" />
                  <h3 className="font-semibold text-white">Today</h3>
                </div>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-400">Date:</span>
                    <span className="text-white font-medium">
                      {tokenData?.today?.date || "N/A"}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-400">Day:</span>
                    <span className="text-white font-medium">
                      {tokenData?.today?.day || "N/A"}
                    </span>
                  </div>
                  <div className="flex justify-between items-center pt-2 border-t border-white/10">
                    <span className="text-gray-400">Tokens Used:</span>
                    <span className="text-2xl font-bold bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-transparent">
                      {tokenData?.today?.tokens_used ?? "N/A"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Weekly */}
              <div className="mb-4">
                <div className="flex items-center gap-2 mb-3">
                  <Calendar className="w-5 h-5 text-blue-400" />
                  <h3 className="font-semibold text-white">Weekly</h3>
                </div>
                <div className="space-y-2">
                  <div className="bg-white/5 border border-white/10 rounded-lg p-4 flex justify-between items-center">
                    <p className="text-white font-medium">Total</p>
                    <span className="text-blue-400 text-2xl font-bold">
                      {getWeeklyTotal()}
                    </span>
                  </div>
                </div>
              </div>

              {/* Monthly */}
              <div className="mb-4">
                <div className="flex items-center gap-2 mb-3">
                  <Calendar className="w-5 h-5 text-green-400" />
                  <h3 className="font-semibold text-white">Monthly</h3>
                </div>
                <div className="space-y-2">
                  <div className="bg-white/5 border border-white/10 rounded-lg p-4 flex justify-between items-center">
                    <p className="text-white font-medium">Total</p>
                    <span className="text-green-400 text-2xl font-bold">
                      {getMonthlyTotal()}
                    </span>
                  </div>
                </div>
              </div>

              {/* All Time */}
              <div>
                <div className="flex items-center gap-2 mb-3">
                  <TrendingUp className="w-5 h-5 text-pink-400" />
                  <h3 className="font-semibold text-white">All Time</h3>
                </div>
                <div className="space-y-2">
                  <div className="bg-white/5 border border-white/10 rounded-lg p-4 flex justify-between items-center">
                    <p className="text-white font-medium">Total</p>
                    <span className="text-pink-400 text-2xl font-bold">
                      {getAllTimeTotal()}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Referral Code Modal*/}
      {showReferralModal && (
        <>
          {/* Overlay */}
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[999]"
            onClick={() => setShowReferralModal(false)}
          />

          {/* Modal */}
          <div
            className="fixed top-1/3 left-1/2 -translate-x-1/2
                          w-full max-w-sm bg-white/10 backdrop-blur-xl
                          border border-white/20 rounded-2xl shadow-2xl
                          z-[1000] p-6 animate-slideDown"
          >
            {/* Header */}
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-bold text-white">
                Your Referral Code
              </h2>
              <button onClick={() => setShowReferralModal(false)}>
                <X className="w-5 h-5 text-gray-400 hover:text-white" />
              </button>
            </div>

            {/* Body */}
            {referralLoading ? (
              <div className="flex justify-center py-10">
                <div className="h-8 w-8 border-2 border-white border-t-transparent rounded-full animate-spin" />
              </div>
            ) : (
              <>
                <div className="bg-white/5 border border-white/20 rounded-lg p-4 text-center">
                  <p className="text-2xl font-bold tracking-widest
                                    bg-gradient-to-r from-purple-400 to-pink-400
                                    bg-clip-text text-transparent">
                    {referralCode}
                  </p>
                </div>

                <button
                  onClick={() => {
                    navigator.clipboard.writeText(referralCode);
                    setCopied(true);
                  }}
                  className="mt-4 w-full bg-gradient-to-r
                                from-purple-600 to-pink-600
                                hover:from-purple-700 hover:to-pink-700
                                py-2 rounded-lg text-white font-semibold"
                >
                  {copied ? "Copied!" : "Copy Code"}
                </button>
              </>
            )}
          </div>
        </>
      )}

      {/* Animations */}
      <style>
        {`
          @keyframes fadeIn {
            from { opacity: 0; }
            to { opacity: 1; }
          }
          .animate-fadeIn {
            animation: fadeIn 0.2s ease-out;
          }
          @keyframes slideDown {
            from {
              opacity: 0;
              transform: translateY(-20px);
            }
            to {
              opacity: 1;
              transform: translateY(0);
            }
          }
          .animate-slideDown {
            animation: slideDown 0.3s ease-out;
          }
          .custom-scrollbar::-webkit-scrollbar {
            width: 8px;
          }
          .custom-scrollbar::-webkit-scrollbar-track {
            background: rgba(255, 255, 255, 0.05);
            border-radius: 4px;
          }
          .custom-scrollbar::-webkit-scrollbar-thumb {
            background: rgba(147, 51, 234, 0.5);
            border-radius: 4px;
          }
          .custom-scrollbar::-webkit-scrollbar-thumb:hover {
            background: rgba(147, 51, 234, 0.7);
          }
        `}
      </style>
    </>
  );
};