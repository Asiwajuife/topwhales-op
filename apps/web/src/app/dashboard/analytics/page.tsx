"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Radar, Bookmark, X, TrendingUp, Award, Activity } from "lucide-react";
import { api, AnalyticsSummary } from "@/lib/api";
import { Card, Skeleton, FOCUS_RING } from "@/components/ui";
import { StatCard } from "@/components/stat-card";

export default function AnalyticsPage() {
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.analytics.summary().then(setSummary).catch((e) => setError(e.message));
  }, []);

  return (
    <div className="p-8 max-w-5xl animate-fade-in">
      <h1 className="text-2xl font-semibold text-gray-900 tracking-tight mb-1">Analytics & Forecast</h1>
      <p className="text-sm text-gray-600 mb-6">Pipeline funnel and signal volume at a glance.</p>

      {error && <p className="text-sm text-red-600 mb-4">{error}</p>}

      {!summary ? (
        <div className="grid grid-cols-3 gap-4 mb-8">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-[104px]" />
          ))}
        </div>
      ) : (
        <>
          <h2 className="text-sm font-medium text-gray-700 mb-3">Funnel</h2>
          <div className="grid grid-cols-3 gap-4 mb-8">
            <StatCard icon={Radar} label="New" value={summary.funnel.NEW} />
            <StatCard hero icon={Bookmark} label="Interested" value={summary.funnel.INTERESTED} />
            <StatCard icon={X} label="Not interested" value={summary.funnel.NOT_INTERESTED} />
          </div>

          <h2 className="text-sm font-medium text-gray-700 mb-3">Score & signals</h2>
          <div className="grid grid-cols-3 gap-4 mb-8">
            <StatCard icon={TrendingUp} label="Average score" value={`${summary.avgScore}/100`} />
            <StatCard icon={Award} label="Top score" value={`${summary.topScore}/100`} />
            <StatCard icon={Activity} label="Signals (7d / 30d)" value={`${summary.signals7d} / ${summary.signals30d}`} />
          </div>

          <h2 className="text-sm font-medium text-gray-700 mb-3">Interested opportunities with a service package</h2>
          <Card>
            {summary.interestedPackages.length === 0 ? (
              <p className="px-5 py-6 text-sm text-gray-500">None yet.</p>
            ) : (
              <div className="divide-y divide-gray-200">
                {summary.interestedPackages.map((p) => (
                  <Link
                    key={p.id}
                    href={`/dashboard/opportunities/${p.opportunityId}`}
                    className={`flex items-center justify-between px-5 py-3 text-sm hover:bg-gray-50/60 transition-colors duration-150 ${FOCUS_RING}`}
                  >
                    <span className="text-gray-800">{p.name}</span>
                    <span className="text-gray-500 text-xs">{p.pricing}</span>
                  </Link>
                ))}
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
