"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Radar, Clock } from "lucide-react";
import { api, WeeklyReport } from "@/lib/api";
import { Card, Skeleton, FOCUS_RING } from "@/components/ui";
import { StatCard, StatusBadge } from "@/components/stat-card";
import { ScorePill } from "@/components/score-pill";

export default function ReportsPage() {
  const [report, setReport] = useState<WeeklyReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.reports.weekly().then(setReport).catch((e) => setError(e.message));
  }, []);

  return (
    <div className="p-8 max-w-5xl animate-fade-in">
      <h1 className="text-2xl font-semibold text-gray-900 tracking-tight mb-1">Weekly Report</h1>
      <p className="text-sm text-gray-600 mb-6">Summary of the last 7 days.</p>

      {error && <p className="text-sm text-red-600 mb-4">{error}</p>}

      {!report ? (
        <div className="grid grid-cols-2 gap-4 mb-8">
          <Skeleton className="h-[104px]" />
          <Skeleton className="h-[104px]" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 mb-8">
            <StatCard icon={Radar} label="New opportunities this week" value={report.newOpportunitiesCount} />
            <StatCard icon={Clock} label="Research runs this week" value={report.runs.length} />
          </div>

          <h2 className="text-sm font-medium text-gray-700 mb-3">Top opportunities this week</h2>
          <Card className="mb-8">
            {report.topOpportunities.length === 0 ? (
              <p className="px-5 py-6 text-sm text-gray-500">No opportunities created this week.</p>
            ) : (
              <div className="divide-y divide-gray-200">
                {report.topOpportunities.map((opp) => (
                  <Link
                    key={opp.id}
                    href={`/dashboard/opportunities/${opp.id}`}
                    className={`flex items-center justify-between gap-4 px-5 py-3 text-sm hover:bg-gray-50/60 transition-colors duration-150 ${FOCUS_RING}`}
                  >
                    <span className="text-gray-800 line-clamp-1">{opp.problemSummary}</span>
                    <ScorePill score={opp.score?.totalScore ?? 0} />
                  </Link>
                ))}
              </div>
            )}
          </Card>

          <h2 className="text-sm font-medium text-gray-700 mb-3">Research runs this week</h2>
          <Card>
            {report.runs.length === 0 ? (
              <p className="px-5 py-6 text-sm text-gray-500">No research runs this week.</p>
            ) : (
              <div className="divide-y divide-gray-200">
                {report.runs.map((run) => (
                  <div key={run.id} className="px-5 py-3 flex items-center justify-between text-sm">
                    <div>
                      <span className="text-gray-800">{run.trigger}</span>
                      {run.targetCompany && <span className="text-gray-500"> — {run.targetCompany}</span>}
                    </div>
                    <div className="flex items-center gap-3 text-gray-500">
                      <span>{run._count ? `${run._count.signals} signals` : ""}</span>
                      <StatusBadge status={run.status} />
                      <span>{new Date(run.startedAt).toLocaleString()}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
