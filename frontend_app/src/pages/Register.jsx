import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { register } from "../services/LoginService";
import { toast } from "react-toastify";
import { useFormik } from "formik";
import * as Yup from "yup";
import { MagicWandIcon } from "../pages/components/Icons";
import { Eye, EyeOff, User, Mail, Lock, CheckCircle, Gift } from "lucide-react";

export default function SignupPage() {
  const navigate = useNavigate();
  const [success, setSuccess] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
   const [showReferral, setShowReferral] = useState(false);

  const formik = useFormik({
    initialValues: {
      firstName: "",
      lastName: "",
      email: "",
      password: "",
      referral_code: "",
      hasReferral: false,
    },

   validationSchema: Yup.object({
  firstName: Yup.string().required("First name is required"),
  lastName: Yup.string().required("Last name is required"),
  email: Yup.string()
    .email("Invalid email")
    .required("Email is required"),
  password: Yup.string()
    .min(6, "Minimum 6 characters")
    .required("Password is required"),
  referral_code: Yup.string().when("hasReferral", {
    is: true,
    then: (schema) => schema.required("Referral code is required"),
    otherwise: (schema) => schema.notRequired(),
    })
  }),

    onSubmit: async (values, { setSubmitting }) => {
      try {
        const payload = {
          email: values.email,
          password: values.password,
          first_name: values.firstName,
          last_name: values.lastName,
          referral_code: values.hasReferral ? values.referral_code : undefined,
        };

        const res = await register(payload);
        if (res.status === 201) {
          toast.success("Registration successful");
          navigate(
            `/verify-otp?email=${encodeURIComponent(values.email)}`
          );
        } else {
          toast.error(res?.data?.message || "Signup failed");
        }
      } catch (error) {
        toast.error(
          error?.response?.data?.message || "Server error. Try again."
        );
      } finally {
        setSubmitting(false);
      }
    },
  });

  return (
    <div className="h-screen overflow-hidden flex items-center justify-center bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 p-4">
      {/* Background decoration */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-80 h-80 bg-purple-500 rounded-full mix-blend-multiply filter blur-xl opacity-20 animate-blob"></div>
        <div className="absolute -bottom-40 -left-40 w-80 h-80 bg-blue-500 rounded-full mix-blend-multiply filter blur-xl opacity-20 animate-blob animation-delay-2000"></div>
        <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-80 h-80 bg-pink-500 rounded-full mix-blend-multiply filter blur-xl opacity-20 animate-blob animation-delay-4000"></div>
      </div>

      <div className="relative bg-white/10 backdrop-blur-xl border border-white/20 rounded-2xl shadow-2xl w-full max-w-md p-8">
        {/* SUCCESS POPUP */}
        {success && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/50 backdrop-blur-sm rounded-2xl z-50 animate-fadeIn">
            <div className="bg-gradient-to-r from-green-500 to-emerald-500 rounded-full p-6 shadow-2xl animate-scaleUp">
              <CheckCircle className="w-16 h-16 text-white" strokeWidth={2.5} />
            </div>
          </div>
        )}
      
         <div className="flex flex-col items-center mb-8">
          <div className="relative">
              <MagicWandIcon className="text-white" />
          </div>
          <p className="text-gray-300 text-sm">Join us today and get started</p>
        </div>
        
        <form onSubmit={formik.handleSubmit} className="space-y-5">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="relative">
                <User className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
                <input
                  name="firstName"
                  placeholder="First Name"
                  className="w-full pl-10 pr-4 py-3 rounded-lg bg-white/5 border border-white/10 text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent transition-all"
                  {...formik.getFieldProps("firstName")}
                />
              </div>
              {formik.touched.firstName && formik.errors.firstName && (
                <p className="text-red-400 text-xs mt-1 ml-1">{formik.errors.firstName}</p>
              )}
            </div>

            <div>
              <div className="relative">
                <User className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
                <input
                  name="lastName"
                  placeholder="Last Name"
                  className="w-full pl-10 pr-4 py-3 rounded-lg bg-white/5 border border-white/10 text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent transition-all"
                  {...formik.getFieldProps("lastName")}
                />
              </div>
              {formik.touched.lastName && formik.errors.lastName && (
                <p className="text-red-400 text-xs mt-1 ml-1">{formik.errors.lastName}</p>
              )}
            </div>
          </div>

          <div>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
              <input
                type="email"
                name="email"
                placeholder="Email Address"
                className="w-full pl-10 pr-4 py-3 rounded-lg bg-white/5 border border-white/10 text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent transition-all"
                {...formik.getFieldProps("email")}
              />
            </div>
            {formik.touched.email && formik.errors.email && (
              <p className="text-red-400 text-xs mt-1 ml-1">{formik.errors.email}</p>
            )}
          </div>

          <div>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
              <input
                type={showPassword ? "text" : "password"}
                name="password"
                placeholder="Password"
                className="w-full pl-10 pr-12 py-3 rounded-lg bg-white/5 border border-white/10 text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent transition-all"
                {...formik.getFieldProps("password")}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-white transition-colors"
              >
                {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>
            {formik.touched.password && formik.errors.password && (
              <p className="text-red-400 text-xs mt-1 ml-1">{formik.errors.password}</p>
            )}
          </div>

          <div className="flex items-center gap-2 mb-3">
          <input
            type="checkbox"
            id="hasReferral"
            checked={formik.values.hasReferral}
            onChange={(e) => {
              formik.setFieldValue("hasReferral", e.target.checked);
              setShowReferral(e.target.checked);
            }}
            className="w-4 h-4 accent-purple-500 cursor-pointer"
          />
          <label
            htmlFor="hasReferral"
            className="text-sm text-gray-300 cursor-pointer"
          >
            Do you have a referral code?
          </label>
        </div>

      {showReferral && (
          <div>
            <div className="relative">
              <Gift className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-5 h-5" />
             <input
                name="referral_code"
                placeholder="Referral code"
                className="w-full pl-10 pr-4 py-3 rounded-lg bg-white/5 border border-white/10 text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-500 transition-all"
                {...formik.getFieldProps("referral_code")}
              />
            </div>

            {formik.touched.referral_code && formik.errors.referral_code && (
              <p className="text-red-400 text-xs mt-1 ml-1">
                {formik.errors.referral_code}
              </p>
            )}
          </div>
        )}
          <button
            type="submit"
            disabled={formik.isSubmitting || success}
            className="w-full bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 py-3 rounded-lg text-white font-semibold shadow-lg hover:shadow-purple-500/50 transition-all duration-300 flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed"
          >
               {formik.isSubmitting ? (
              <div className="flex items-center gap-3">
                {/* Spinner */}
                <div className="relative">
                  <div className="w-6 h-6 border-2 border-white/40 border-t-white rounded-full animate-spin"></div>
                  <div className="absolute inset-0 flex items-center justify-center">
                    <MagicWandIcon className="w-3 h-3 text-white animate-pulse" />
                  </div>
                </div>

                <span className="animate-pulse">Creating account...</span>
              </div>
            ) : (
              <>
                <span>Create Account</span>
              </>
            )}
          </button>
        </form>

        {/* Footer */}
        <div className="mt-6 text-center">
          <p className="text-gray-300 text-sm">
            Already have an account?{" "}
            <Link
              to="/login"
              className="text-purple-400 hover:text-purple-300 font-semibold transition-colors"
            >
              Sign In
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}