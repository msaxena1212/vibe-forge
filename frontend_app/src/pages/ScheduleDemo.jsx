import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { useFormik } from "formik";
import * as Yup from "yup";
import { toast } from "react-toastify";
import { User, Building2, Briefcase, Mail, Phone, FileText, ArrowRight } from "lucide-react";
import { MagicWandIcon } from "./components/Icons";
import { createLead } from "../services/LoginService";

export default function ScheduleDemo() {
  const navigate = useNavigate();
  const formik = useFormik({
    initialValues: {
      fullName: "",
      organizationName: "",
      roleTitle: "",
      workEmail: "",
      phone: "",
      useCase: "",
      consent: false,
    },

    validationSchema: Yup.object({
      fullName: Yup.string().required("Full name is required"),
      organizationName: Yup.string().required("Organization name is required"),
      roleTitle: Yup.string().required("Role/Title is required"),
      workEmail: Yup.string()
        .email("Invalid email address")
        .required("Work email is required"),
      phone: Yup.string(),
      useCase: Yup.string(),
      consent: Yup.boolean()
        .oneOf([true], "You must consent to proceed")
        .required("Consent is required"),
    }),

    onSubmit: async (values, { setSubmitting, resetForm }) => {
      try {
        // Payload structure to be sent to the API
        const payload = {
          full_name: values.fullName,
          organization_name: values.organizationName,
          role_title: values.roleTitle,
          work_email: values.workEmail,
          phone: values.phone || null, // Optional field
          use_case: values.useCase || null, // Optional field
          consent: values.consent,
        };

        // Example payload:
        // {
        //   "full_name": "John Doe",
        //   "organization_name": "Acme Corp",
        //   "role_title": "CTO",
        //   "work_email": "john.doe@acmecorp.com",
        //   "phone": "+1234567890", // or null if not provided
        //   "use_case": "Looking to automate our workflow processes", // or null if not provided
        //   "consent": true
        // }

        console.log("Demo request payload:", payload);
        
        // Call the API endpoint
        await createLead(payload);
        
        toast.success("Demo request submitted successfully! We'll be in touch soon.");
        resetForm();
        
        // Navigate to home page after successful submission
        setTimeout(() => {
          navigate("/");
        }, 1500); // Small delay to show the success message
      } catch (error) {
        toast.error(
          error?.response?.data?.message || "Failed to submit request. Please try again."
        );
      } finally {
        setSubmitting(false);
      }
    },
  });

  return (
    <div className="min-h-screen w-screen flex flex-col bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900">
      {/* Header */}
      <header className="relative flex justify-between items-center p-4 lg:px-6 sticky top-0 z-20 h-[80px] bg-gradient-to-br from-slate-900/80 via-purple-900/80 to-slate-900/80 backdrop-blur-sm border-b border-white/10">
        <div className="flex items-center gap-3">
          <Link to="/" className="relative cursor-pointer">
            <MagicWandIcon className="text-white relative z-10" />
          </Link>
        </div>
        <div className="flex items-center gap-3">
          <Link
            to="/"
            className="text-purple-400 hover:text-purple-300 text-sm font-medium transition-colors"
          >
            Back to home
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 flex items-center justify-center p-4 sm:p-6 md:p-8">
        {/* Background decoration */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute -top-20 -right-20 w-40 h-40 sm:w-60 sm:h-60 md:w-80 md:h-80 bg-purple-500 rounded-full mix-blend-multiply filter blur-xl opacity-20 animate-blob"></div>
          <div className="absolute -bottom-20 -left-20 w-40 h-40 sm:w-60 sm:h-60 md:w-80 md:h-80 bg-blue-500 rounded-full mix-blend-multiply filter blur-xl opacity-20 animate-blob animation-delay-2000"></div>
          <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-40 h-40 sm:w-60 sm:h-60 md:w-80 md:h-80 bg-pink-500 rounded-full mix-blend-multiply filter blur-xl opacity-20 animate-blob animation-delay-4000"></div>
        </div>

        {/* Form */}
        <div className="relative z-10 w-full flex justify-center">
          <div className="bg-white/10 backdrop-blur-xl border border-white/20 rounded-2xl shadow-2xl p-5 sm:p-6 max-w-md mx-auto">
            <h2 className="text-xl sm:text-2xl font-bold text-white text-center mb-5">
              Schedule A Demo
            </h2>

            <form onSubmit={formik.handleSubmit} className="space-y-4">
              {/* Full Name */}
              <div>
                <label className="text-gray-200 text-xs font-medium mb-1.5 block">
                  Full Name <span className="text-red-400">*</span>
                </label>
                <div className="relative">
                  <User className="absolute left-2.5 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
                  <input
                    type="text"
                    name="fullName"
                    placeholder="Full Name"
                    className="w-full pl-9 pr-3 py-2 text-sm rounded-lg bg-white/5 border border-white/10 text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent transition-all"
                    {...formik.getFieldProps("fullName")}
                  />
                </div>
                {formik.touched.fullName && formik.errors.fullName && (
                  <p className="text-red-400 text-xs mt-1 ml-1">{formik.errors.fullName}</p>
                )}
              </div>

              {/* Organization Name and Role/Title side by side */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-gray-200 text-xs font-medium mb-1.5 block">
                    Organization Name <span className="text-red-400">*</span>
                  </label>
                  <div className="relative">
                    <Building2 className="absolute left-2.5 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
                    <input
                      type="text"
                      name="organizationName"
                      placeholder="Your Company / Organization"
                      className="w-full pl-9 pr-3 py-2 text-sm rounded-lg bg-white/5 border border-white/10 text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent transition-all"
                      {...formik.getFieldProps("organizationName")}
                    />
                  </div>
                  {formik.touched.organizationName && formik.errors.organizationName && (
                    <p className="text-red-400 text-xs mt-1 ml-1">{formik.errors.organizationName}</p>
                  )}
                </div>

                <div>
                  <label className="text-gray-200 text-xs font-medium mb-1.5 block">
                    Role/Title <span className="text-red-400">*</span>
                  </label>
                  <div className="relative">
                    <Briefcase className="absolute left-2.5 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
                    <input
                      type="text"
                      name="roleTitle"
                      placeholder="Role / Title"
                      className="w-full pl-9 pr-3 py-2 text-sm rounded-lg bg-white/5 border border-white/10 text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent transition-all"
                      {...formik.getFieldProps("roleTitle")}
                    />
                  </div>
                  {formik.touched.roleTitle && formik.errors.roleTitle && (
                    <p className="text-red-400 text-xs mt-1 ml-1">{formik.errors.roleTitle}</p>
                  )}
                </div>
              </div>

              {/* Work Email */}
              <div>
                <label className="text-gray-200 text-xs font-medium mb-1.5 block">
                  Work Email <span className="text-red-400">*</span>
                </label>
                <div className="relative">
                  <Mail className="absolute left-2.5 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
                  <input
                    type="email"
                    name="workEmail"
                    placeholder="Work Email"
                    className="w-full pl-9 pr-3 py-2 text-sm rounded-lg bg-white/5 border border-white/10 text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent transition-all"
                    {...formik.getFieldProps("workEmail")}
                  />
                </div>
                <p className="text-gray-400 text-xs mt-1 ml-1">
                  Use organization email for faster response.
                </p>
                {formik.touched.workEmail && formik.errors.workEmail && (
                  <p className="text-red-400 text-xs mt-1 ml-1">{formik.errors.workEmail}</p>
                )}
              </div>

              {/* Phone No. (Optional) */}
              <div>
                <label className="text-gray-200 text-xs font-medium mb-1.5 block">
                  Phone No. <span className="text-gray-400 text-xs">(Optional)</span>
                </label>
                <div className="relative">
                  <Phone className="absolute left-2.5 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
                  <input
                    type="tel"
                    name="phone"
                    placeholder="Phone Number"
                    className="w-full pl-9 pr-3 py-2 text-sm rounded-lg bg-white/5 border border-white/10 text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent transition-all"
                    {...formik.getFieldProps("phone")}
                  />
                </div>
                {formik.touched.phone && formik.errors.phone && (
                  <p className="text-red-400 text-xs mt-1 ml-1">{formik.errors.phone}</p>
                )}
              </div>

              {/* Use Case */}
              <div>
                <label className="text-gray-200 text-xs font-medium mb-1.5 block">
                  Tell us your use case
                </label>
                <div className="relative">
                  <FileText className="absolute left-2.5 top-3 text-gray-400 w-4 h-4" />
                  <textarea
                    name="useCase"
                    placeholder="Share context, goals, and constraints"
                    rows="3"
                    className="w-full pl-9 pr-3 py-2 text-sm rounded-lg bg-white/5 border border-white/10 text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent transition-all resize-none"
                    {...formik.getFieldProps("useCase")}
                  />
                </div>
                <p className="text-gray-400 text-xs mt-1 ml-1">
                  Optional, but helps us tailor our response.
                </p>
                {formik.touched.useCase && formik.errors.useCase && (
                  <p className="text-red-400 text-xs mt-1 ml-1">{formik.errors.useCase}</p>
                )}
              </div>

              {/* Consent and Privacy */}
              <div>
                <div className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    id="consent"
                    name="consent"
                    checked={formik.values.consent}
                    onChange={formik.handleChange}
                    onBlur={formik.handleBlur}
                    className="mt-0.5 w-3.5 h-3.5 accent-purple-500 cursor-pointer flex-shrink-0"
                  />
                  <label htmlFor="consent" className="text-gray-300 text-xs leading-relaxed cursor-pointer">
                    By submitting this form, I acknowledge and consent to the collection and processing 
                    of my personal information (name, email, phone, organization) for the purpose of 
                    handling my demo request and for marketing communications. I understand that I can 
                    opt out at any time. Please refer to our{" "}
                    <Link
                      to="/privacy-policy"
                      className="text-purple-400 hover:text-purple-300 underline transition-colors"
                    >
                      Privacy Statement
                    </Link>
                    {" "}for more information.
                  </label>
                </div>
                {formik.touched.consent && formik.errors.consent && (
                  <p className="text-red-400 text-xs mt-1 ml-5">{formik.errors.consent}</p>
                )}
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={formik.isSubmitting}
                className="w-full bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 py-2.5 rounded-lg text-white text-sm font-semibold shadow-lg hover:shadow-purple-500/50 transition-all duration-300 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed mt-4"
              >
                {formik.isSubmitting ? (
                  <div className="flex items-center gap-3">
                    <div className="relative">
                      <div className="w-5 h-5 border-2 border-white/40 border-t-white rounded-full animate-spin"></div>
                      <div className="absolute inset-0 flex items-center justify-center">
                        <MagicWandIcon className="w-3 h-3 text-white animate-pulse" />
                      </div>
                    </div>
                    <span className="animate-pulse">Submitting...</span>
                  </div>
                ) : (
                  <>
                    <span>Request a demo</span>
                    <ArrowRight className="w-5 h-5" />
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
