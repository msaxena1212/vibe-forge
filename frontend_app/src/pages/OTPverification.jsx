import React, { useEffect, useRef, useState } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { VERIFY_EMAIL } from "../services/LoginService";
import { Mail, Shield, CheckCircle, AlertCircle } from "lucide-react";
import { MagicWandIcon } from "../pages/components/Icons";

export default function OTPVerificationPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const email = params.get("email");
  const { login } = useAuth();

  const OTP_LENGTH = 4;
  const inputRefs = useRef([]);

  const [otp, setOtp] = useState(Array(OTP_LENGTH).fill(""));
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const [timer, setTimer] = useState(30);
  const [canResend, setCanResend] = useState(false);

  useEffect(() => {
    if (timer === 0) {
      setCanResend(true);
      return;
    }

    const interval = setInterval(() => setTimer((t) => t - 1), 1000);
    return () => clearInterval(interval);
  }, [timer]);

  const handleChange = (index, value) => {
    if (/^\d?$/.test(value)) {
      const newOtp = [...otp];
      newOtp[index] = value;
      setOtp(newOtp);

      if (value && index < OTP_LENGTH - 1) {
        inputRefs.current[index + 1]?.focus();
      }
    }
  };

  const handleKeyDown = (e, index) => {
    if (e.key === "Backspace" && !otp[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handleVerify = async (e) => {
    e.preventDefault();
    setError("");

    const otpValue = otp.join("");

    if (otpValue.length !== OTP_LENGTH) {
      setError("Enter complete OTP");
      return;
    }

    try {
      const res = await VERIFY_EMAIL({
        email,
        otp: otpValue,
      });

      console.log("OTP verify response:", res);

      if (res?.status === 200 || res?.data?.message === "OTP verified successfully") {
        localStorage.setItem("accessToken", res.data.access);
        localStorage.setItem("refreshToken", res.data.refresh);
        login();
        setSuccess(true);
        setTimeout(() => navigate("/app"), 1500);
      } else {
        setError(res?.data?.message || "Invalid OTP");
      }
    } catch (err) {
      console.log(err?.response);
      setError(err?.response?.data?.message || "Server error. Try again.");
    }
  };

  const handleResend = async () => {
    setError("");
    setSuccess(false);

    try {
      setTimer(30);
      setCanResend(false);
    } catch {
      setError("Unable to resend. Try again.");
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 p-6 relative overflow-hidden">
      {/* Animated background elements */}
      <div className="absolute inset-0 overflow-hidden">
        <div className="absolute w-96 h-96 bg-purple-500/10 rounded-full blur-3xl -top-48 -left-48 animate-pulse"></div>
        <div className="absolute w-96 h-96 bg-blue-500/10 rounded-full blur-3xl -bottom-48 -right-48 animate-pulse delay-1000"></div>
      </div>

      <div className="relative bg-white/5 backdrop-blur-xl p-10 rounded-2xl shadow-2xl max-w-md w-full border border-white/10">
        {/* Icon header */}
        <div className="flex flex-col items-center mb-8">
                 <div className="relative">
                   <div className="absolute inset-0 bg-gradient-to-r from-purple-500 to-pink-500 rounded-full blur-lg opacity-50 animate-pulse"></div>
                     <MagicWandIcon className="text-white" />
                 </div>
             <h1 className="text-white text-3xl mb-2 font-bold text-center tracking-tight">
          Verify Your Identity
        </h1>
         <p className="text-gray-300 text-center mb-8 text-sm">
          We've sent a verification code to
        </p>
        </div>

        {/* Email display */}
        <div className="flex items-center justify-center gap-2 mb-8 bg-white/5 rounded-lg p-3 border border-white/10">
          <Mail className="w-4 h-4 text-purple-400" />
          <span className="text-purple-300 font-medium text-sm">{email}</span>
        </div>

        <form onSubmit={handleVerify} className="space-y-6">
          {/* OTP Input */}
          <div>
            <label className="block text-gray-300 text-sm font-medium mb-3 text-center">
              Enter 4-digit code
            </label>
            <div className="flex justify-center gap-3">
              {otp.map((digit, index) => (
                <input
                  key={index}
                  type="text"
                  maxLength={1}
                  value={digit}
                  ref={(el) => (inputRefs.current[index] = el)}
                  onChange={(e) => handleChange(index, e.target.value)}
                  onKeyDown={(e) => handleKeyDown(e, index)}
                  className="w-14 h-14 text-center text-2xl font-bold bg-white/10 text-white rounded-xl outline-none border-2 border-white/20 focus:border-purple-400 focus:bg-white/15 transition-all duration-200 shadow-lg"
                />
              ))}
            </div>
          </div>

          {/* Error message */}
          {error && (
            <div className="flex items-center gap-2 text-red-300 bg-red-500/20 p-3 rounded-lg border border-red-500/30">
              <AlertCircle className="w-5 h-5 flex-shrink-0" />
              <p className="text-sm">{error}</p>
            </div>
          )}

          {/* Success message */}
          {success && (
            <div className="flex items-center gap-2 text-green-300 bg-green-500/20 p-3 rounded-lg border border-green-500/30">
              <CheckCircle className="w-5 h-5 flex-shrink-0" />
              <p className="text-sm">OTP Verified Successfully!</p>
            </div>
          )}

          {/* Verify button */}
          <button
            type="submit"
            className="w-full bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700 py-3.5 rounded-xl text-white font-semibold shadow-lg hover:shadow-xl transition-all duration-200 transform hover:scale-[1.02]"
          >
            Verify Code
          </button>
        </form>

        {/* Resend section */}
        <div className="text-center mt-6 pt-6 border-t border-white/10">
          {!canResend ? (
            <p className="text-gray-400 text-sm">
              Didn't receive the code?{" "}
              <span className="text-purple-400 font-semibold">
                Resend in {timer}s
              </span>
            </p>
          ) : (
            <div className="space-y-2">
              <p className="text-gray-400 text-sm">Didn't receive the code?</p>
              <button
                onClick={handleResend}
                className="text-purple-400 hover:text-purple-300 font-semibold text-sm hover:underline transition-colors"
              >
                Resend Code
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}