import React, { useState, useEffect } from "react";
import { Send, ArrowRight } from "lucide-react";
import { MagicWandIcon } from "../pages/components/Icons";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { Header } from "./components/Header";

const texts = [
  "Ask ZYNO Genie to create a website...",
  "Ask ZYNO Genie to create a dashboard...",
  "Ask ZYNO Genie to create an API...",
  "Ask ZYNO Genie to create a React component...",
];

const MainHeader = () => {
  const navigate = useNavigate();

  return (
    <header className="app-header sticky top-0 z-20 flex items-center justify-between">
      <div className="flex items-center gap-2">
        <MagicWandIcon />
      </div>

      {/* <button
        onClick={() => navigate("/login")}
        className="btn-text px-4 py-2 rounded-full bg-purple-500/10 border border-purple-500/20 text-purple-300"
      >
        Get started
      </button> */}
        <button
        onClick={() => navigate("/schedule-demo")}
        className="btn-text px-4 py-2 rounded-full bg-purple-500/10 border border-purple-500/20 text-purple-300"
      >
        Request a preview
      </button>
    </header>
  );
};

export default function Dashboard() {
  const [message, setMessage] = useState("");
  const [placeholder, setPlaceholder] = useState("");
  const [textIndex, setTextIndex] = useState(0);
  const [charIndex, setCharIndex] = useState(0);
  const [isDeleting, setIsDeleting] = useState(false);

  const navigate = useNavigate();
  const { user } = useAuth();

  /* Typing effect */
  useEffect(() => {
    if (message) return;

    const current = texts[textIndex];
    const speed = isDeleting ? 30 : 60;

    const timeout = setTimeout(() => {
      if (!isDeleting) {
        setPlaceholder(current.slice(0, charIndex + 1));
        setCharIndex((p) => p + 1);
        if (charIndex === current.length) {
          setTimeout(() => setIsDeleting(true), 1200);
        }
      } else {
        setPlaceholder(current.slice(0, charIndex - 1));
        setCharIndex((p) => p - 1);
        if (charIndex === 0) {
          setIsDeleting(false);
          setTextIndex((p) => (p + 1) % texts.length);
        }
      }
    }, speed);

    return () => clearTimeout(timeout);
  }, [charIndex, isDeleting, textIndex, message]);

  const handleSubmit = () => {
    if (!message.trim()) return;
    localStorage.setItem("pendingPrompt", message);
    navigate(user ? "/app" : "/login");
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  useEffect(() => {
  if (user?.is_staff) {
    navigate("/admin/dashboard", { replace: true });
  }
}, [user, navigate]);


  return (
    <div className="min-h-screen w-full bg-gradient-to-br from-gray-950 via-gray-900 to-gray-950 flex flex-col overflow-hidden">
      {user ? <Header /> : <MainHeader />}

      {/* Background blobs - controlled by CSS media query */}
      <div className="dashboard-blob-container fixed inset-0 pointer-events-none opacity-30">
        <div className="absolute top-1/4 left-1/4 w-80 h-80 bg-purple-500 rounded-full blur-3xl animate-blob" />
        <div className="absolute top-1/3 right-1/4 w-80 h-80 bg-pink-500 rounded-full blur-3xl animate-blob animation-delay-2000" />
        <div className="absolute bottom-1/4 left-1/3 w-80 h-80 bg-blue-500 rounded-full blur-3xl animate-blob animation-delay-4000" />
      </div>

      {/* Main Content */}
      <main className="main-content-padding relative z-10 flex-1 flex items-start md:items-center justify-center">
        <div className="w-full max-w-3xl lg:max-w-4xl content-spacing flex flex-col">
          {/* Hero Section */}
          <div className="text-center space-y-4">
            <span className="hero-badge inline-block px-3 py-1  rounded-full bg-purple-500/10 border border-purple-500/20 text-purple-300">
              AI-Powered Application
            </span>
                        {/* <span  onClick={() => navigate("/schedule-demo")} className="hero-badge inline-block mx-2 px-3 py-1  rounded-full bg-purple-500/10 border border-purple-500/20 text-purple-300">
              Request a preview
            </span> */}

         <h1 className="hero-title font-bold text-white leading-tight">
            your wish,
            <span className="block leading-tight pb-1 bg-gradient-to-r from-purple-400 to-blue-400 bg-clip-text text-transparent">
              &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;your app
            </span>
          </h1>
            <p className="hero-description text-gray-400 max-w-2xl mx-auto">
              Create apps, websites, and components by chatting with AI.
            </p>

          </div>

          {/* Preview Button */}
          {/* <div className="flex justify-center mt-8">
            <button
              onClick={() => navigate("/schedule-demo")}
              className="btn-text px-8 py-4 text-lg rounded-full bg-purple-500/10 border border-purple-500/20 text-purple-300 hover:bg-purple-500/20 transition-colors font-medium"
            >
              Request a preview
            </button>
          </div> */}
          <div className="flex justify-center mt-8">
            <button
              onClick={() => navigate("/schedule-demo")}
              className="bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 py-4 px-12 rounded-full text-white text-lg font-semibold shadow-lg hover:shadow-purple-500/50 transition-all duration-300 flex items-center justify-center gap-3"
            >
              <span>Request a preview</span>
              <ArrowRight className="w-6 h-6" />
            </button>
          </div>

          {/* Input Section */}
          {/* <div className="relative">
            <div className="absolute -inset-0.5 bg-gradient-to-r from-purple-600 to-blue-600 rounded-xl opacity-20 blur" />

            <div className="relative bg-gray-900/90 rounded-xl border border-white/10 overflow-hidden">
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={placeholder}
                rows={2}
                className="input-textarea input-container w-full py-4 bg-transparent text-white resize-none outline-none"
              />

              <div className="flex justify-end p-3 border-t border-white/5">
                <button
                  onClick={handleSubmit}
                  disabled={!message.trim()}
                  className={`btn-text flex items-center gap-2 px-4 py-2 rounded-lg font-medium transition ${
                    message.trim()
                      ? "bg-gradient-to-r from-purple-600 to-blue-600 text-white"
                      : "bg-gray-800 text-gray-500 cursor-not-allowed"
                  }`}
                >
                  Send <Send size={14} />
                </button>
              </div>   
            </div>
          </div> */}
        </div>
      </main>

      {/* Footer */}
    <footer className="relative z-10 w-full">
      <hr className="w-full border-white/10" />
      <div className="py-4 flex justify-center gap-6">
        <button
          onClick={() => navigate("/privacy-policy")}
          className="text-sm text-gray-400 hover:text-purple-400 transition"
        >
          Privacy Policy
        </button>
        <button onClick={() => navigate("/terms")}
            className="text-sm text-gray-400 hover:text-purple-400 transition"
          >
          Terms & conditions
        </button>
        <button onClick={() => navigate("/rules")}
            className="text-sm text-gray-400 hover:text-purple-400 transition"
          >
          Platform rules
        </button>
      </div>
    </footer>
    </div>
  );
}