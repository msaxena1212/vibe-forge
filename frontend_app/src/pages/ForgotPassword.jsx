import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { MagicWandIcon } from "../pages/components/Icons";
import { toast } from "react-toastify";
import { useFormik } from "formik";
import * as Yup from "yup";
import { Mail, Lock, Key, Eye, EyeOff, ArrowLeft, Send } from "lucide-react";
import { forgotPassword, resetPassword } from "../services/LoginService";

export default function ForgotPassword() {
  const navigate = useNavigate();

  const [step, setStep] = useState(1); 
  const [email, setEmail] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  /*STEP 1 */
  const emailFormik = useFormik({
    initialValues: { email: "" },
    validationSchema: Yup.object({
      email: Yup.string()
        .email("Invalid email address")
        .required("Email is required"),
    }),
    onSubmit: async (values, { setSubmitting }) => {
      try {
        const res = await forgotPassword({ email: values.email });
        toast.success(res?.data?.message || "OTP sent to your email 📩");

        setEmail(values.email);
        setStep(2); 
      } catch (error) {
        toast.error(
          error?.response?.data?.message || "Something went wrong"
        );
      } finally {
        setSubmitting(false);
      }
    },
  });

  /* RESET PASSWORD */
  const resetFormik = useFormik({
    initialValues: {
      otp: "",
      newPassword: "",
      confirmPassword: "",
    },
    validationSchema: Yup.object({
      otp: Yup.string()
        .length(4, "OTP must be 4 digits")
        .required("OTP is required"),
      newPassword: Yup.string()
        .min(6, "Minimum 6 characters")
        .required("New password is required"),
      confirmPassword: Yup.string()
        .oneOf([Yup.ref("newPassword")], "Passwords must match")
        .required("Confirm password is required"),
    }),
    onSubmit: async (values, { setSubmitting }) => {
      try {
        const res = await resetPassword({
          email,
          otp: values.otp,
          new_password: values.newPassword,
          confirm_password: values.confirmPassword,
        });

        toast.success(res?.data?.message || "Password reset successful 🔐");
        navigate("/login");
      } catch (error) {
        toast.error(
          error?.response?.data?.message || "Invalid OTP or expired"
        );
      } finally {
        setSubmitting(false);
      }
    },
  });

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 p-4">
      <div className="bg-white/10 backdrop-blur-xl border border-white/20 rounded-2xl w-full max-w-md p-8">

        {/* HEADER */}
        <div className="text-center mb-6">
          <MagicWandIcon className="text-white mx-auto" />
          <p className="text-gray-300 mt-2 text-sm">
            {step === 1 ? "Forgot your password?" : "Reset your password"}
          </p>
        </div>

        {/* STEP 1 */}
        {step === 1 && (
          <form onSubmit={emailFormik.handleSubmit} className="space-y-5">
            <div>
              <label className="text-gray-200 text-sm">Email</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="email"
                  name="email"
                  className="w-full pl-10 py-3 bg-white/5 text-white rounded-lg"
                  {...emailFormik.getFieldProps("email")}
                />
              </div>
              {emailFormik.touched.email && emailFormik.errors.email && (
                <p className="text-red-400 text-xs">
                  {emailFormik.errors.email}
                </p>
              )}
            </div>
              <button
              type="submit"
              disabled={emailFormik.isSubmitting}
              className="w-full bg-gradient-to-r from-purple-600 to-pink-600
                        py-3 rounded-lg text-white
                        flex items-center justify-center
                        gap-3 transition-all"
            >
              {emailFormik.isSubmitting ? (
                <>
                  <div className="relative">
                    <div className="w-6 h-6 border-2 border-white/40 border-t-white rounded-full animate-spin"></div>
                    <div className="absolute inset-0 flex items-center justify-center">
                      <MagicWandIcon className="w-3 h-3 text-white animate-pulse" />
                    </div>
                  </div>
                  <span className="animate-pulse">verifying...</span>
                </>
              ) : (
                <>
                  <Send size={18} />
                  <span>Send OTP</span>
                </>
              )}
            </button>
          </form>
        )}

        {/* ================= STEP 2 UI ================= */}
        {step === 2 && (
          <form onSubmit={resetFormik.handleSubmit} className="space-y-5">

            <div>
              <label className="text-gray-200 text-sm">OTP</label>
              <div className="relative">
                <Key className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  name="otp"
                  className="w-full pl-10 py-3 bg-white/5 text-white rounded-lg"
                  {...resetFormik.getFieldProps("otp")}
                />
              </div>
            </div>

            <div>
              <label className="text-gray-200 text-sm">New Password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type={showPassword ? "text" : "password"}
                  name="newPassword"
                  className="w-full pl-10 pr-12 py-3 bg-white/5 text-white rounded-lg"
                  {...resetFormik.getFieldProps("newPassword")}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
                >
                  {showPassword ? <EyeOff /> : <Eye />}
                </button>
              </div>
            </div>

            <div>
              <label className="text-gray-200 text-sm">Confirm Password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type={showConfirm ? "text" : "password"}
                  name="confirmPassword"
                  className="w-full pl-10 pr-12 py-3 bg-white/5 text-white rounded-lg"
                  {...resetFormik.getFieldProps("confirmPassword")}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm(!showConfirm)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
                >
                  {showConfirm ? <EyeOff /> : <Eye />}
                </button>
              </div>
            </div>

              <button
                type="submit"
                disabled={resetFormik.isSubmitting}
                className="w-full bg-gradient-to-r from-purple-600 to-pink-600
                          py-3 rounded-lg text-white
                          flex items-center justify-center
                          gap-3 transition-all"
              >
                {resetFormik.isSubmitting ? (
                  <>
                    <div className="relative">
                      <div className="w-6 h-6 border-2 border-white/40 border-t-white rounded-full animate-spin"></div>
                      <div className="absolute inset-0 flex items-center justify-center">
                        <MagicWandIcon className="w-3 h-3 text-white animate-pulse" />
                      </div>
                    </div>
                    <span className="animate-pulse">Verifying...</span>
                  </>
                ) : (
                  <span>Reset Password</span>
                )}
              </button>
          </form>
        )}

        {/* FOOTER */}
        <div className="text-center mt-6">
          <Link to="/login" className="text-purple-400 text-sm flex justify-center gap-1">
            <ArrowLeft size={16} /> Back to Login
          </Link>
        </div>
      </div>
    </div>
  );
}
