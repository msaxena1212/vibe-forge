import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { MagicWandIcon } from "../pages/components/Icons";
import { login } from "../services/LoginService";
import { toast } from "react-toastify";
import { useFormik } from "formik";
import * as Yup from "yup";
import { Eye, EyeOff, Lock, Mail, LogIn } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";

export default function LoginPage() {
  const { login: authLogin } = useAuth();
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);

  const formik = useFormik({
    initialValues: {
      email: "",
      password: "",
    },

    validationSchema: Yup.object({
      email: Yup.string()
        .email("Invalid email address")
        .required("Email is required"),
      password: Yup.string().required("Password is required"),
    }),

    onSubmit: async (values, { setSubmitting }) => {
      try {
        const res = await login({
          username: values.email,
          password: values.password,
        });
        const data = res.data;
        authLogin(data.user);
        if (data.access) {
          localStorage.setItem("accessToken", data.access);
        }
        if (data.refresh) {
          localStorage.setItem("refreshToken", data.refresh);
        }
        toast.success("Login successful");

        const pendingPrompt = localStorage.getItem("pendingPrompt");

        if (pendingPrompt) {
          navigate("/");
        } else if (data.user?.is_staff) {
          navigate("/admin/dashboard");
        } else {
          navigate("/");
        }
      } catch (error) {
        console.log("eer", error);
        const message =
          error?.response?.data?.detail ||
          error?.response?.data?.message ||
          "Invalid credentials";
        toast.error(message || "Invalid credentials");
      } finally {
        setSubmitting(false);
      }
    },
  });

  return (
    <div className="min-h-screen w-screen flex items-center justify-center bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 p-4 sm:p-6 md:p-8">
      {/* Background decoration - responsive sizing */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-20 -right-20 w-40 h-40 sm:w-60 sm:h-60 md:w-80 md:h-80 bg-purple-500 rounded-full mix-blend-multiply filter blur-xl opacity-20 animate-blob"></div>
        <div className="absolute -bottom-20 -left-20 w-40 h-40 sm:w-60 sm:h-60 md:w-80 md:h-80 bg-blue-500 rounded-full mix-blend-multiply filter blur-xl opacity-20 animate-blob animation-delay-2000"></div>
        <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-40 h-40 sm:w-60 sm:h-60 md:w-80 md:h-80 bg-pink-500 rounded-full mix-blend-multiply filter blur-xl opacity-20 animate-blob animation-delay-4000"></div>
      </div>

      <div className="relative bg-white/10 backdrop-blur-xl border border-white/20 rounded-xl sm:rounded-2xl shadow-2xl w-full max-w-md p-6 sm:p-8">
        {/* Logo & Header - responsive spacing */}
        <div className="flex flex-col items-center sm:mb-8">
          <div className="relative scale-90 sm:scale-100">
            <MagicWandIcon className="text-white" />
          </div>
        </div>

        <form onSubmit={formik.handleSubmit} className="space-y-4 sm:space-y-5">
          <div>
            <label className="text-gray-200 text-xs sm:text-sm font-medium mb-1.5 sm:mb-2 block">
              Email
            </label>
            <div className="relative">
              <Mail className="absolute left-2.5 sm:left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4 sm:w-5 sm:h-5" />
              <input
                type="email"
                name="email"
                className="w-full pl-9 sm:pl-10 pr-3 sm:pr-4 py-2.5 sm:py-3 text-sm sm:text-base bg-white/5 border border-white/10 text-white placeholder-gray-400 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent transition-all"
                placeholder="you@example.com"
                {...formik.getFieldProps("email")}
              />
            </div>
            {formik.touched.email && formik.errors.email && (
              <p className="text-red-400 text-xs mt-1 ml-1">
                {formik.errors.email}
              </p>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5 sm:mb-2">
              <label className="text-gray-200 text-xs sm:text-sm font-medium">
                Password
              </label>
              <Link
                to="/forgot-password"
                className="text-purple-400 hover:text-purple-300 text-xs transition-colors"
              >
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <Lock className="absolute left-2.5 sm:left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4 sm:w-5 sm:h-5" />
              <input
                type={showPassword ? "text" : "password"}
                name="password"
                className="w-full pl-9 sm:pl-10 pr-10 sm:pr-12 py-2.5 sm:py-3 text-sm sm:text-base bg-white/5 border border-white/10 text-white placeholder-gray-400 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent transition-all"
                placeholder="••••••••"
                {...formik.getFieldProps("password")}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-2.5 sm:right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-white transition-colors"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4 sm:w-5 sm:h-5" />
                ) : (
                  <Eye className="w-4 h-4 sm:w-5 sm:h-5" />
                )}
              </button>
            </div>
            {formik.touched.password && formik.errors.password && (
              <p className="text-red-400 text-xs mt-1 ml-1">
                {formik.errors.password}
              </p>
            )}
          </div>
          <button
            type="submit"
            disabled={formik.isSubmitting}
            className="w-full bg-gradient-to-r from-purple-600 to-pink-600
                      hover:from-purple-700 hover:to-pink-700
                      py-2.5 sm:py-3 rounded-lg text-white text-sm sm:text-base font-semibold
                      shadow-lg hover:shadow-purple-500/50
                      transition-all duration-300
                      flex items-center justify-center gap-2 sm:gap-3
                      disabled:opacity-50 disabled:cursor-not-allowed mt-5 sm:mt-6"
          >
            {formik.isSubmitting ? (
              <div className="flex items-center gap-2 sm:gap-3">
                {/* Spinner */}
                <div className="relative">
                  <div className="w-5 h-5 sm:w-6 sm:h-6 border-2 border-white/40 border-t-white rounded-full animate-spin"></div>
                  <div className="absolute inset-0 flex items-center justify-center">
                    <MagicWandIcon className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-white animate-pulse" />
                  </div>
                </div>
                <span className="animate-pulse text-sm sm:text-base">
                  Signing in...
                </span>
              </div>
            ) : (
              <>
                <LogIn className="w-4 h-4 sm:w-5 sm:h-5" />
                <span className="text-sm sm:text-base">Sign In</span>
              </>
            )}
          </button>
        </form>

        {/* Divider - responsive spacing */}
        <div className="relative my-5 sm:my-6">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-white/10"></div>
          </div>
          <div className="relative flex justify-center text-xs sm:text-sm">
            <span className="px-3 sm:px-4 bg-transparent text-gray-400">
              or
            </span>
          </div>
        </div>

        {/* Footer - responsive text */}
        <div className="text-center">
          <p className="text-gray-300 text-xs sm:text-sm">
            Don't have an account?{" "}
            <Link
              to="/register"
              className="text-purple-400 hover:text-purple-300 font-semibold transition-colors"
            >
              Create Account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}