import React, { useEffect, useState } from "react";
import { FileText } from "lucide-react";
import { getPlatformRules } from "../services/LoginService";

export default function PlatformRules() {
  const [rule, setRule] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchPlatformRules = async () => {
    try {
      const res = await getPlatformRules();
      setRule(res.data || null);
      console.log(res.data,"data platform")
    } catch (error) {
      console.error("Failed to fetch platform rules", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPlatformRules();
  }, []);

  const formatDate = (date) =>
    date
      ? new Date(date).toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "long",
          year: "numeric",
        })
      : "—"; 

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200">
      {/* Header */}
      <header className="border-b border-slate-800">
        <div className="max-w-6xl mx-auto px-6 py-8 flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-purple-500/10">
            <FileText className="text-purple-500" size={26} />
          </div>
          <div>
            <h1 className="text-3xl font-bold text-white">
             Platform Rules
            </h1>
            <p className="text-sm text-slate-400">
              Please read these rules carefully before using our platform
            </p>
          </div>
        </div>
      </header>

      {/* Content */}
      <main className="max-w-6xl mx-auto px-6 py-10">
        {loading ? (
          <div className="text-center text-slate-400 py-20">
            Loading platfrom Rules...
          </div>
        ) : !rule ? (
          <div className="text-center text-slate-400 py-20">
            Platform Rules are not available at the moment.
          </div>
        ) : (
          <article className="bg-slate-900 border border-slate-800 rounded-2xl shadow-xl">
            {/* Meta Info */}
            <div className="border-b border-slate-800 px-6 py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <h2 className="text-xl font-semibold text-white">
                {rule.title}
              </h2>

              <div className="text-sm text-slate-400 space-y-1 sm:text-right">
                <p>Version: {rule.version}</p>
                <p>Effective Date: {formatDate(rule.published_at)}</p>
                <p>Last Updated: {formatDate(rule.updated_at)}</p>
              </div>
            </div>

            {/* Sections */}
            <div className="px-6 py-8 space-y-10">
          {rule?.content?.rules?.map((section, index) => (
            <section key={section.id || index} className="space-y-4">
                <h3 className="text-lg font-semibold text-white">
                {index + 1}. {section.title}
                </h3>

                {section.description && (
                <p className="text-slate-300 leading-relaxed whitespace-pre-line">
                    {section.description}
                </p>
                )}
            {index !== rule.content.rules.length - 1 && (
            <hr className="border-slate-800 mt-8" />
            )}
        </section>
        ))}

            </div>
          </article>
        )}
      </main>
    </div>
  );
}
