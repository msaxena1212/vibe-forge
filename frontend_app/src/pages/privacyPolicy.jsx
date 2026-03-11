import React, { useEffect, useState } from "react";
import { FileText } from "lucide-react";
import {GetPrivacyPolicyPublicView} from "../services/LoginService";

export default function PrivacyPolicy() {
  const [policy, setPolicy] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchPolicy = async () => {
    try {
      const res = await GetPrivacyPolicyPublicView();
      setPolicy(res.data || null);
    } catch (error) {
        console.log(error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPolicy();
  }, []);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200">
      {/* Header */}
      <div className="border-b border-slate-800">
        <div className="max-w-5xl mx-auto px-6 py-8 flex items-center gap-3">
          <FileText className="text-purple-500" size={28} />
          <h1 className="text-3xl font-bold text-white">
            Privacy Policy
          </h1>
        </div>
      </div>

      {/* Content */}
      <main className="max-w-5xl mx-auto px-6 py-10">
        {loading ? (
          <p className="text-slate-400">Loading privacy policy...</p>
        ) : !policy ? (
          <div className="text-center text-slate-400">
            Privacy policy is not available at the moment.
          </div>
        ) : (
          <article className="bg-slate-900 border border-slate-800 rounded-xl p-6 md:p-8 shadow-lg">
            <h2 className="text-2xl font-semibold text-white mb-4">
              {policy.title}
            </h2>

            <div className="prose prose-invert max-w-none prose-p:text-slate-300 prose-li:text-slate-300">
              <p className="whitespace-pre-line">
                {policy.content}
              </p>
            </div>
          </article>
        )}
      </main>
    </div>
  );
}
