import React, { useState } from "react";
import Sidebar from "../pages/components/Sidebar";
import { Eye, EyeOff } from "lucide-react";
import { changePassword } from "../services/LoginService";
import { toast } from "react-toastify";
import { useNavigate } from "react-router-dom";

export default function SecuritySettings() {
  const [showPassword, setShowPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const [form, setForm] = useState({
    current_password: "",
    new_password: "",
    confirm_password: "",
  });

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleSubmit = async () => {
    if (form.new_password !== form.confirm_password) {
      toast.error("New password and confirm password do not match");
      return;
    }

    try {
      setLoading(true);
      await changePassword(form);
      toast.success("Password updated successfully");

      setForm({
        current_password: "",
        new_password: "",
        confirm_password: "",
      });

      navigate("/");
    } catch (error) {
      toast.error(
        error.response?.data?.detail || "Failed to update password"
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-gray-100">
      {/* Sidebar */}
      <div className="hidden md:block fixed left-0 top-0 h-full w-64">
        <Sidebar />
      </div>

      {/* Page Content */}
      <div className="flex-1 md:ml-64 p-4 md:p-10">
        <h2 className="text-3xl font-bold mb-8 text-gray-800">
          Security Settings
        </h2>

        <div className="bg-white rounded-2xl shadow-lg max-w-lg mx-auto p-8">
          {/* Header */}
          <div className="mb-6 text-center">
            <h3 className="text-xl font-semibold text-gray-700">
              Change Your Password
            </h3>
            <p className="text-gray-400 mt-1 text-sm">
              Make sure your new password is strong and secure.
            </p>
          </div>

          <div className="space-y-5">
            {/* Current Password */}
            <div className="relative">
              <input
                name="current_password"
                type={showPassword ? "text" : "password"}
                placeholder="Current Password"
                value={form.current_password}
                onChange={handleChange}
                className="w-full px-4 py-3 pr-12 border border-gray-300 rounded-xl focus:ring-2 focus:ring-red-400 focus:outline-none transition"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-3 text-gray-500 hover:text-gray-700 transition"
              >
                {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
              </button>
            </div>

            {/* New Password */}
            <div className="relative">
              <input
                name="new_password"
                type={showNewPassword ? "text" : "password"}
                placeholder="New Password"
                value={form.new_password}
                onChange={handleChange}
                className="w-full px-4 py-3 pr-12 border border-gray-300 rounded-xl focus:ring-2 focus:ring-red-400 focus:outline-none transition"
              />
              <button
                type="button"
                onClick={() => setShowNewPassword(!showNewPassword)}
                className="absolute right-3 top-3 text-gray-500 hover:text-gray-700 transition"
              >
                {showNewPassword ? <EyeOff size={20} /> : <Eye size={20} />}
              </button>
            </div>

            {/* Confirm Password */}
            <input
              name="confirm_password"
              type="password"
              placeholder="Confirm New Password"
              value={form.confirm_password}
              onChange={handleChange}
              className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-red-400 focus:outline-none transition"
            />

            {/* Button */}
            <button
              onClick={handleSubmit}
              disabled={loading}
              className="w-full py-3 bg-gradient-to-r from-red-500 to-red-600 hover:from-red-600 hover:to-red-700 text-white font-semibold rounded-xl shadow-lg transition disabled:opacity-50"
            >
              {loading ? "Updating..." : "Update Password"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
