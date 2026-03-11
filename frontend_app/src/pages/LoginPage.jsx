import React, { useState, useEffect } from 'react';
import { Mail, Lock, Eye, EyeOff, GraduationCap, Sparkles, BookOpen, Brain } from 'lucide-react';

// Animated Background Component
const AnimatedBackground = () => {
  const [particles, setParticles] = useState([]);
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });

  useEffect(() => {
    // Generate random particles
    const newParticles = Array.from({ length: 30 }, (_, i) => ({
      id: i,
      size: Math.random() * 8 + 2,
      left: Math.random() * 100,
      top: Math.random() * 100,
      delay: Math.random() * 5,
      duration: Math.random() * 3 + 2,
      opacity: Math.random() * 0.5 + 0.3,
    }));
    setParticles(newParticles);

    const handleMouseMove = (e) => {
      setMousePos({
        x: (e.clientX / window.innerWidth - 0.5) * 20,
        y: (e.clientY / window.innerHeight - 0.5) * 20,
      });
    };

    window.addEventListener('mousemove', handleMouseMove);
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, []);

  return (
    <div className="absolute inset-0 overflow-hidden">
      {/* Gradient Background */}
      <div 
        className="absolute inset-0 opacity-80 transition-transform duration-1000"
        style={{
          background: `
            radial-gradient(circle at 25% 25%, rgba(139, 26, 247, 0.4) 0%, transparent 40%),
            radial-gradient(circle at 75% 75%, rgba(155, 138, 251, 0.3) 0%, transparent 50%),
            radial-gradient(circle, rgba(99, 65, 174, 0.2) 0%, transparent 60%)
          `,
          filter: 'blur(40px)',
          transform: `translate(${mousePos.x}px, ${mousePos.y}px)`,
        }}
      />

      {/* Floating Particles */}
      {particles.map((particle) => (
        <div
          key={particle.id}
          className="absolute rounded-full opacity-30"
          style={{
            width: `${particle.size}px`,
            height: `${particle.size}px`,
            left: `${particle.left}%`,
            top: `${particle.top}%`,
            background: `rgba(${Math.random() * 50 + 150}, ${Math.random() * 100 + 50}, ${Math.random() * 100 + 150}, ${particle.opacity})`,
            animation: `float ${particle.duration}s ease-in-out infinite`,
            animationDelay: `${particle.delay}s`,
          }}
        />
      ))}

      <style>{`
        @keyframes float {
          0%, 100% {
            transform: translateY(0) translateX(0) scale(1);
          }
          25% {
            transform: translateY(-20px) translateX(10px) scale(1.1);
          }
          50% {
            transform: translateY(-10px) translateX(-15px) scale(1.2);
          }
          75% {
            transform: translateY(-30px) translateX(5px) scale(1.15);
          }
        }
      `}</style>
    </div>
  );
};

// Rotating Icons Component
const RotatingIcons = () => {
  const [rotation, setRotation] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setRotation((prev) => (prev + 0.5) % 360);
    }, 50);
    return () => clearInterval(interval);
  }, []);

  const icons = [
    { Icon: BookOpen, angle: 0, radius: 140 },
    { Icon: Brain, angle: 72, radius: 120 },
    { Icon: Sparkles, angle: 144, radius: 100 },
    { Icon: GraduationCap, angle: 216, radius: 80 },
    { Icon: BookOpen, angle: 288, radius: 60 },
  ];

  return (
    <div className="relative w-full h-80 flex items-center justify-center">
      {/* Orbit Rings */}
      <div className="absolute w-72 h-72 rounded-full border border-purple-500/20" style={{ transform: `rotate(${rotation}deg)` }} />
      <div className="absolute w-52 h-52 rounded-full border border-purple-500/30" style={{ transform: `rotate(${-rotation * 1.5}deg)` }} />
      <div className="absolute w-36 h-36 rounded-full border border-purple-500/40" style={{ transform: `rotate(${rotation * 2}deg)` }} />

      {/* Center Icon */}
      <div className="relative z-20 bg-gradient-to-br from-purple-600 to-purple-800 rounded-full w-24 h-24 flex items-center justify-center shadow-lg shadow-purple-500/50">
        <GraduationCap className="h-12 w-12 text-white" />
      </div>

      {/* Orbiting Icons */}
      {icons.map(({ Icon, angle, radius }, i) => {
        const currentAngle = rotation + angle;
        const x = Math.cos((currentAngle * Math.PI) / 180) * radius;
        const y = Math.sin((currentAngle * Math.PI) / 180) * radius;

        return (
          <div
            key={i}
            className="absolute bg-gradient-to-br from-purple-500 to-purple-700 rounded-full p-3 shadow-md"
            style={{
              transform: `translate(${x}px, ${y}px)`,
              transition: 'transform 0.05s linear',
            }}
          >
            <Icon className="h-6 w-6 text-white" />
          </div>
        );
      })}
    </div>
  );
};

// Main Login Page Component
export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    // Simulate API call
    await new Promise(resolve => setTimeout(resolve, 1500));
    console.log('Login:', { email, password, rememberMe });
    setIsLoading(false);
  };

  return (
    <div className="relative flex min-h-screen overflow-hidden bg-slate-950">
      <AnimatedBackground />

      <div className="flex max-w-6xl mx-auto my-8 px-4 z-20 items-center justify-center w-full">
        <div className="bg-slate-900/50 backdrop-blur-xl border border-purple-500/20 rounded-3xl shadow-2xl shadow-purple-500/10 p-8 flex flex-col lg:flex-row w-full overflow-hidden">
          
          {/* Left Side - Branding */}
          <div className="lg:w-1/2 p-6 flex flex-col justify-center items-center">
            <div className="space-y-6 text-center mb-8">
              <div className="flex justify-center mb-4">
                <div className="flex items-center gap-3">
                  <GraduationCap className="text-purple-500 text-6xl w-16 h-16" />
                  <span className="text-white font-bold text-5xl">PowerAi</span>
                </div>
              </div>
              <p className="text-gray-300 text-xl max-w-xl mx-auto">
                Transform assessment with intelligent AI-powered tools built for the future of learning
              </p>
            </div>

            <RotatingIcons />

            {/* Feature Pills */}
            <div className="grid grid-cols-3 gap-6 mt-8 w-full max-w-3xl">
              {[
                { icon: Sparkles, label: 'AI-Powered Grading' },
                { icon: BookOpen, label: 'Smart Assessments' },
                { icon: GraduationCap, label: 'Learning Analytics' },
              ].map(({ icon: Icon, label }) => (
                <div key={label} className="flex flex-col items-center text-center space-y-2">
                  <div className="rounded-full bg-purple-500/10 p-3 mb-2">
                    <Icon className="h-6 w-6 text-purple-500" />
                  </div>
                  <h3 className="text-white text-sm font-medium">{label}</h3>
                </div>
              ))}
            </div>
          </div>

          {/* Right Side - Login Form */}
          <div className="w-full lg:w-1/2 flex items-center justify-center p-6 z-10">
            <div className="w-full max-w-md">
              <div className="rounded-3xl border border-purple-500/20 bg-slate-800/70 backdrop-blur-lg shadow-xl">
                <div className="flex flex-col p-6 space-y-1">
                  <h3 className="text-2xl font-bold tracking-tight text-white">Welcome Back</h3>
                  <p className="text-sm text-gray-400">Sign in to unleash the power of AI in education</p>
                </div>

                <div className="p-6 pt-0 space-y-4">
                  {/* Email Input */}
                  <div className="space-y-2">
                    <div className="relative w-full">
                      <div className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500">
                        <Mail className="h-5 w-5 text-purple-500/80" />
                      </div>
                      <input
                        type="email"
                        className="flex w-full rounded-md border px-3 py-2 pl-10 h-11 text-white bg-slate-900/70 border-purple-500/20 focus:border-purple-500 focus:ring-2 focus:ring-purple-500/20 focus:outline-none transition-all"
                        placeholder="Email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                      />
                    </div>
                  </div>

                  {/* Password Input */}
                  <div className="space-y-2">
                    <div className="relative">
                      <div className="relative w-full">
                        <div className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500">
                          <Lock className="h-5 w-5 text-purple-500/80" />
                        </div>
                        <input
                          type={showPassword ? 'text' : 'password'}
                          className="flex w-full rounded-md border px-3 py-2 pl-10 h-11 pr-10 text-white bg-slate-900/70 border-purple-500/20 focus:border-purple-500 focus:ring-2 focus:ring-purple-500/20 focus:outline-none transition-all"
                          placeholder="Password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-3 top-2.5 text-white/70 hover:text-white transition-colors"
                        >
                          {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Remember Me & Forgot Password */}
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <input
                        type="checkbox"
                        id="remember"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="h-4 w-4 rounded border-purple-500/20 bg-slate-900/70 text-purple-500 focus:ring-purple-500"
                      />
                      <label htmlFor="remember" className="text-sm text-white/70 cursor-pointer">
                        Remember me
                      </label>
                    </div>
                    <a className="text-sm font-medium text-purple-400 hover:text-purple-300" href="#forgot">
                      Forgot password?
                    </a>
                  </div>

                  {/* Submit Button */}
                  <button
                    onClick={handleSubmit}
                    disabled={isLoading}
                    className="w-full h-11 rounded-lg bg-gradient-to-r from-purple-600 to-purple-800 text-white font-medium text-sm flex items-center justify-center gap-2 hover:from-purple-700 hover:to-purple-900 transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed shadow-lg hover:shadow-purple-500/50"
                  >
                    {isLoading ? (
                      <div className="flex items-center gap-2">
                        <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        <span>Signing in...</span>
                      </div>
                    ) : (
                      <>
                        <span>Sign in</span>
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
                        </svg>
                      </>
                    )}
                  </button>

                  {/* Divider */}
                  <div className="relative my-4">
                    <div className="absolute inset-0 flex items-center">
                      <div className="w-full border-t border-gray-700" />
                    </div>
                    <div className="relative flex justify-center text-sm">
                      <span className="px-4 bg-transparent text-gray-400">or continue with</span>
                    </div>
                  </div>

                  {/* Google Sign In */}
                  <button
                    type="button"
                    className="w-full h-11 rounded-lg bg-white text-gray-700 font-medium text-sm flex items-center justify-center gap-2 hover:bg-gray-50 transition-all duration-300"
                  >
                    <svg className="w-5 h-5" viewBox="0 0 24 24">
                      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                    </svg>
                    Sign in with Google
                  </button>

                  {/* Sign Up Link */}
                  <div className="text-center text-sm text-white/70">
                    Don't have an account?{' '}
                    <a className="text-purple-400 hover:text-purple-300 hover:underline transition-colors" href="#signup">
                      Sign up
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}