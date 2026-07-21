"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api, ClaudeCostSummary, Opportunity, ResearchRun } from "@/lib/api";
import { Play, TrendingUp, Radar, Clock, DollarSign, Trash2 } from "lucide-react";
import { Card, Skeleton, FOCUS_RING, formatUsd } from "@/components/ui";
import { StatCard, StatusBadge } from "@/components/stat-card";

export default function ExecutiveDashboard() {
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [runs, setRuns] = useState<ResearchRun[]>([]);
  const [costs, setCosts] = useState<ClaudeCostSummary | null>(null);
  const [running, setRunning] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const [opps, runList, costSummary] = await Promise.all([
      api.opportunities.list(),
      api.research.listRuns(),
      api.research.getCosts(),
    ]);
    setOpportunities(opps);
    setRuns(runList);
    setCosts(costSummary);
  }

  useEffect(() => {
    load()
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  async function handleRunNow() {
    setRunning(true);
    setError(null);
    try {
      await api.research.run();
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setRunning(false);
    }
  }

  async function handleDeleteRun(id: string) {
    if (!confirm("Delete this research run and its collected signals? This cannot be undone.")) return;
    setError(null);
    try {
      await api.research.deleteRun(id);
      setRuns((prev) => prev.filter((r) => r.id !== id));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const newThisWeek = opportunities.filter((o) => new Date(o.createdAt).getTime() > weekAgo).length;
  const topScore = opportunities[0]?.score?.totalScore ?? 0;
  const lastRun = runs[0];

  return (
    <div className="p-8 max-w-6xl animate-fade-in">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900 tracking-tight">Executive Dashboard</h1>
          <p className="text-sm text-gray-600 mt-1">Your AI agency's daily operating system.</p>
        </div>
        <button
          onClick={handleRunNow}
          disabled={running}
          className="flex items-center gap-2 rounded-full bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white text-sm font-medium px-5 py-2.5 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white cursor-pointer"
        >
          <Play size={15} />
          {running ? "Queuing run..." : "Run research now"}
        </button>
      </div>

      {error && <p className="text-sm text-red-600 mb-4">{error}</p>}

      <div className="grid grid-cols-4 gap-4 mb-8">
        {loading ? (
          <>
            <Skeleton className="h-[104px]" />
            <Skeleton className="h-[104px]" />
            <Skeleton className="h-[104px]" />
            <Skeleton className="h-[104px]" />
          </>
        ) : (
          <>
            <StatCard hero icon={Radar} label="New opportunities this week" value={newThisWeek} />
            <StatCard icon={TrendingUp} label="Top opportunity score" value={`${topScore}/100`} />
            <StatCard icon={Clock} label="Last run status" value={lastRun ? lastRun.status : "No runs yet"} />
            <StatCard icon={DollarSign} label="Claude spend (workspace total)" value={formatUsd(costs?.totalCostUsd ?? 0)} />
          </>
        )}
      </div>

      <Card>
        <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between">
          <h2 className="text-sm font-medium text-gray-800">Recent research runs</h2>
          <Link
            href="/dashboard/opportunities"
            className="text-xs text-brand-600 hover:text-brand-800 transition-colors duration-150"
          >
            View opportunity feed →
          </Link>
        </div>
        <div className="divide-y divide-gray-200">
          {loading && (
            <div className="px-5 py-3 space-y-3">
              <Skeleton className="h-5" />
              <Skeleton className="h-5" />
              <Skeleton className="h-5" />
            </div>
          )}
          {!loading && runs.length === 0 && (
            <p className="px-5 py-6 text-sm text-gray-500">No research runs yet. Click "Run research now" to start.</p>
          )}
          {runs.map((run) => (
            <Link
              key={run.id}
              href={`/dashboard/research-runs/${run.id}`}
              className={`group px-5 py-3 flex items-center justify-between text-sm hover:bg-gray-50/60 transition-colors duration-150 ${FOCUS_RING}`}
            >
              <div>
                <span className="text-gray-800">{run.trigger}</span>
                {run.targetCompany && <span className="text-gray-500"> — {run.targetCompany}</span>}
              </div>
              <div className="flex items-center gap-3 text-gray-500">
                <span>{run._count ? `${run._count.signals} signals` : ""}</span>
                <StatusBadge status={run.status} />
                <span>{new Date(run.startedAt).toLocaleString()}</span>
                <button
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handleDeleteRun(run.id);
                  }}
                  aria-label="Delete research run"
                  className={`opacity-0 group-hover:opacity-100 focus-visible:opacity-100 text-gray-400 hover:text-red-600 transition-colors duration-150 cursor-pointer rounded ${FOCUS_RING}`}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </Link>
          ))}
        </div>
      </Card>
    </div>
  );
}

