import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { LogOut, X } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";

export const AdminHeader = () => {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [showProfileModal, setShowProfileModal] = useState(false);

  const firstLetter = user?.first_name?.charAt(0)?.toUpperCase() || "";
  const lastLetter = user?.last_name?.charAt(0)?.toUpperCase() || "";

const handleLogout = () => {
  logout();
  navigate("/", { replace: true });
};
  return (
    <>
      {/* HEADER */}
      <header className="relative flex justify-end items-center p-4 lg:px-6  border-white/10 bg-white/5 backdrop-blur-xl sticky top-0 z-20 h-16">
        {/* Avatar Right Side */}
        <button
          onClick={() => setShowProfileModal(true)}
          className="w-10 h-10 rounded-full bg-gradient-to-r from-purple-600 to-pink-600
                     flex items-center justify-center text-white font-bold text-sm
                     hover:shadow-lg hover:shadow-purple-500/40 transition-all"
        >
          A
        </button>
      </header>

      {/* PROFILE MODAL */}
      {showProfileModal && (
        <>
          {/* Overlay */}
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-sm z-40 animate-fadeIn"
            onClick={() => setShowProfileModal(false)}
          />

          {/* Modal */}
          <div className="fixed top-20 right-4 lg:right-6 w-72 bg-white/10 backdrop-blur-xl
                          border border-white/20 rounded-2xl shadow-2xl z-50 animate-slideDown">
            {/* Modal Header */}
            <div className="flex items-center justify-between p-4 border-b border-white/10">
              <h3 className="text-lg font-semibold text-white">Admin</h3>
              <button
                onClick={() => setShowProfileModal(false)}
                className="p-2 hover:bg-white/10 rounded-lg"
              >
                <X className="w-5 h-5 text-gray-400 hover:text-white" />
              </button>
            </div>

            {/* Actions */}
            <div className="p-4">
              <button
                onClick={handleLogout}
                className="w-full flex items-center gap-3 p-3
                           hover:bg-red-500/10 rounded-lg transition-colors"
              >
                <LogOut className="w-5 h-5 text-red-400" />
                <span className="text-red-400 font-medium">Logout</span>
              </button>
            </div>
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
              transform: translateY(-15px);
            }
            to {
              opacity: 1;
              transform: translateY(0);
            }
          }
          .animate-slideDown {
            animation: slideDown 0.25s ease-out;
          }
        `}
      </style>
    </>
  );
};
