"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, RotateCw } from "lucide-react";
import { api, ClaudeCostSummary, ResearchRunDetail, RunSignal, SignalOutcome } from "@/lib/api";
import { Card, Skeleton, FOCUS_RING, formatUsd } from "@/components/ui";
import { StatusBadge } from "@/components/stat-card";

const STAGE_ORDER: { agentName: string; label: string }[] = [
  { agentName: "SignalCollector", label: "Signal collection" },
  { agentName: "OpportunityAnalyst", label: "Analysis" },
  { agentName: "Scoring", label: "Scoring" },
  { agentName: "ServiceGenerator", label: "Service generation" },
];

const OUTCOME_STYLES: Record<SignalOutcome, string> = {
  PENDING: "bg-gray-200 text-gray-800",
  OPPORTUNITY_CREATED: "bg-emerald-50 text-emerald-700",
  NOT_AN_OPPORTUNITY: "bg-gray-100 text-gray-600",
  FILTERED_BY_RULES: "bg-amber-50 text-amber-700",
  ANALYSIS_FAILED: "bg-red-50 text-red-600",
  SCORING_FAILED: "bg-red-50 text-red-600",
  PACKAGING_FAILED: "bg-red-50 text-red-600",
  SAVE_FAILED: "bg-red-50 text-red-600",
};

const OUTCOME_LABELS: Record<SignalOutcome, string> = {
  PENDING: "Pending",
  OPPORTUNITY_CREATED: "Opportunity created",
  NOT_AN_OPPORTUNITY: "Not an opportunity",
  FILTERED_BY_RULES: "Filtered by rules",
  ANALYSIS_FAILED: "Analysis failed",
  SCORING_FAILED: "Scoring failed",
  PACKAGING_FAILED: "Packaging failed",
  SAVE_FAILED: "Save failed",
};

function formatDuration(startedAt: string, finishedAt: string | null): string {
  if (!finishedAt) return "in progress";
  const ms = new Date(finishedAt).getTime() - new Date(startedAt).getTime();
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

export default function ResearchRunDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [run, setRun] = useState<ResearchRunDetail | null>(null);
  const [costs, setCosts] = useState<ClaudeCostSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.research
      .getRun(id)
      .then((r) => (r ? setRun(r) : setError("Research run not found")))
      .catch((e) => setError(e.message));
    api.research.getCosts().then(setCosts).catch(() => {});
  }, [id]);

  if (error) return <p className="p-8 text-sm text-red-600">{error}</p>;
  if (!run)
    return (
      <div className="p-8 max-w-4xl space-y-3">
        <Skeleton className="h-6 w-2/3" />
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="h-32 mt-4" />
      </div>
    );

  const stageByName = new Map(run.agentLogs.map((log) => [log.agentName, log]));
  const droppedCount = run.signals.filter((s) => s.outcome !== "OPPORTUNITY_CREATED" && s.outcome !== "PENDING").length;

  return (
    <div className="p-8 max-w-4xl animate-fade-in">
      <button
        onClick={() => router.back()}
        className={`flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-800 transition-colors duration-150 mb-6 cursor-pointer rounded ${FOCUS_RING}`}
      >
        <ArrowLeft size={14} /> Back
      </button>

      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 tracking-tight">
            {run.trigger}
            {run.targetCompany && <span className="text-gray-500 font-normal"> — {run.targetCompany}</span>}
          </h1>
          <p className="text-xs text-gray-500 mt-1">
            Started {new Date(run.startedAt).toLocaleString()} · {formatDuration(run.startedAt, run.finishedAt)}
          </p>
        </div>
        <StatusBadge status={run.status} />
      </div>

      <p className="text-xs text-gray-500 mt-3">
        Claude cost this run: <span className="text-gray-800 font-medium">{formatUsd(run.totalCostUsd)}</span>
        {" "}({run.totalInputTokens.toLocaleString()} in / {run.totalOutputTokens.toLocaleString()} out)
        {costs && (
          <>
            {" · "}Workspace total to date: <span className="text-gray-800 font-medium">{formatUsd(costs.totalCostUsd)}</span>
          </>
        )}
      </p>

      {run.error && (
        <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span className="font-medium">Run failed:</span> {run.error}
        </div>
      )}

      <h2 className="text-sm font-medium text-gray-700 mt-8 mb-3">Pipeline stages</h2>
      <Card className="divide-y divide-gray-200 mb-8">
        {STAGE_ORDER.map(({ agentName, label }) => {
          const log = stageByName.get(agentName);
          return (
            <div key={agentName} className="px-5 py-3 flex items-center justify-between gap-4 text-sm">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-gray-800 font-medium">{label}</span>
                  <StatusBadge status={log?.status ?? "PENDING"} />
                </div>
                {log?.summary && <p className="text-xs text-gray-500 mt-0.5">{log.summary}</p>}
                {log?.error && <p className="text-xs text-red-600 mt-0.5">{log.error}</p>}
                {!log && <p className="text-xs text-gray-400 mt-0.5">Not reached</p>}
                {log && log.estimatedCostUsd != null && (
                  <p className="text-xs text-gray-400 mt-0.5">
                    {(log.inputTokens ?? 0).toLocaleString()} in / {(log.outputTokens ?? 0).toLocaleString()} out ·{" "}
                    {formatUsd(log.estimatedCostUsd)}
                  </p>
                )}
              </div>
              {log && <span className="text-xs text-gray-400 shrink-0">{formatDuration(log.startedAt, log.finishedAt)}</span>}
            </div>
          );
        })}
      </Card>

      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm font-medium text-gray-700">Signals ({run.signals.length})</h2>
        {droppedCount > 0 && <span className="text-xs text-gray-500">{droppedCount} dropped or failed</span>}
      </div>

      {run.signals.length === 0 ? (
        <p className="text-sm text-gray-500">No signals collected for this run.</p>
      ) : (
        <div className="space-y-2">
          {run.signals.map((signal) => (
            <SignalRow key={signal.id} signal={signal} />
          ))}
        </div>
      )}
    </div>
  );
}

function SignalRow({ signal }: { signal: RunSignal }) {
  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <a
            href={signal.url}
            target="_blank"
            rel="noreferrer"
            className={`text-sm text-gray-900 hover:text-brand-800 transition-colors duration-150 line-clamp-1 rounded ${FOCUS_RING}`}
          >
            {signal.title}
          </a>
          <p className="text-xs text-gray-500 mt-1">{signal.source}</p>
          {signal.outcomeReason && <p className="text-xs text-gray-600 mt-1.5">{signal.outcomeReason}</p>}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {signal.retryCount > 0 && (
            <span
              className="flex items-center gap-1 text-xs text-amber-700 bg-amber-50 rounded-full px-2 py-0.5"
              title={`${signal.retryCount} retry attempt(s) during processing`}
            >
              <RotateCw size={11} /> {signal.retryCount}
            </span>
          )}
          <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${OUTCOME_STYLES[signal.outcome]}`}>
            {OUTCOME_LABELS[signal.outcome]}
          </span>
        </div>
      </div>
      {signal.outcome === "OPPORTUNITY_CREATED" && signal.opportunity && (
        <Link
          href={`/dashboard/opportunities/${signal.opportunity.id}`}
          className={`inline-block mt-2 text-xs text-brand-600 hover:text-brand-800 transition-colors duration-150 rounded ${FOCUS_RING}`}
        >
          View opportunity →
        </Link>
      )}
    </Card>
  );
}
