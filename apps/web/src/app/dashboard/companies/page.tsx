"use client";

import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { api, Company } from "@/lib/api";
import { CardLink, Skeleton, FOCUS_RING } from "@/components/ui";

export default function CompaniesPage() {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [name, setName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function load() {
    api.companies
      .list()
      .then(setCompanies)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }

  useEffect(load, []);

  async function handleAnalyze(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.companies.analyze(name.trim());
      setMessage(res.message);
      setName("");
      setTimeout(load, 1500);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="p-8 max-w-4xl animate-fade-in">
      <h1 className="text-2xl font-semibold text-gray-900 tracking-tight mb-1">Company Analysis</h1>
      <p className="text-sm text-gray-600 mb-6">Enter a company name or domain for a one-click AI opportunity analysis.</p>

      <form onSubmit={handleAnalyze} className="flex gap-2 mb-8">
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. acme.com or Acme Corp"
            className={`w-full rounded-md bg-white border border-gray-200 pl-9 pr-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 ${FOCUS_RING}`}
          />
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="rounded-full bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white text-sm font-medium px-4 py-2 transition-colors duration-150 cursor-pointer"
        >
          {submitting ? "Queuing..." : "Analyze"}
        </button>
      </form>

      {message && <p className="text-sm text-emerald-700 mb-4">{message} — refresh in a minute to see results.</p>}
      {error && <p className="text-sm text-red-600 mb-4">{error}</p>}

      <div className="grid gap-2">
        {loading && Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-[56px]" />)}
        {!loading &&
          companies.map((c) => (
            <CardLink key={c.id} href={`/dashboard/companies/${c.id}`} className="flex items-center justify-between px-5 py-4">
              <div>
                <p className="text-sm font-medium text-gray-900">{c.name}</p>
                <p className="text-xs text-gray-500">
                  {c.lastAnalyzedAt ? `Last analyzed ${new Date(c.lastAnalyzedAt).toLocaleString()}` : "Analysis queued"}
                </p>
              </div>
            </CardLink>
          ))}
        {!loading && companies.length === 0 && <p className="text-sm text-gray-500">No companies analyzed yet.</p>}
      </div>
    </div>
  );
}
