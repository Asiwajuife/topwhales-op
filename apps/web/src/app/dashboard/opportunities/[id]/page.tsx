"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Bookmark, BookOpen, FileText, X } from "lucide-react";
import { api, Opportunity } from "@/lib/api";
import { ScorePill } from "@/components/score-pill";
import { Card, Skeleton, FOCUS_RING } from "@/components/ui";
import { OpportunityChat } from "@/components/opportunity-chat";

const SCORE_LABELS: Record<string, string> = {
  demand: "Demand",
  competition: "Low competition",
  profitability: "Profitability",
  easeOfImplementation: "Ease of implementation",
  aiReadiness: "AI readiness",
  recurringRevenue: "Recurring revenue",
  scalability: "Scalability",
  marketGrowth: "Market growth",
  urgency: "Urgency",
  salesDifficulty: "Sales ease",
};

export default function OpportunityDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [opp, setOpp] = useState<Opportunity | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.opportunities.get(id).then(setOpp).catch((e) => setError(e.message));
  }, [id]);

  async function setStatus(status: "INTERESTED" | "NOT_INTERESTED") {
    if (!opp) return;
    const updated = await api.opportunities.updateStatus(opp.id, status);
    setOpp(updated);
  }

  if (error) return <p className="p-8 text-sm text-red-600">{error}</p>;
  if (!opp)
    return (
      <div className="p-8 max-w-4xl space-y-3">
        <Skeleton className="h-6 w-2/3" />
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="h-32 mt-4" />
      </div>
    );

  return (
    <div className="p-8 max-w-4xl animate-fade-in">
      <button
        onClick={() => router.back()}
        className="flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-800 transition-colors duration-150 mb-6 cursor-pointer"
      >
        <ArrowLeft size={14} /> Back
      </button>

      <div className="flex items-start justify-between gap-4 mb-6">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 tracking-tight">{opp.problemSummary}</h1>
          <p className="text-xs text-gray-500 mt-1">
            Source: {opp.signal?.source ?? "company analysis"} · {opp.complexity} complexity · {opp.estDevTime}
          </p>
        </div>
        <ScorePill score={opp.score?.totalScore ?? 0} />
      </div>

      <div className="flex gap-2 mb-8">
        <ActionButton active={opp.status === "INTERESTED"} onClick={() => setStatus("INTERESTED")} icon={Bookmark}>
          Interested
        </ActionButton>
        <ActionButton active={opp.status === "NOT_INTERESTED"} onClick={() => setStatus("NOT_INTERESTED")} icon={X}>
          Not interested
        </ActionButton>
        {opp.status === "INTERESTED" && (
          <Link
            href={`/dashboard/opportunities/${opp.id}/roadmap`}
            className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm border border-brand-600/40 bg-brand-600/15 text-brand-700 hover:bg-brand-600/25 transition-colors duration-150 ${FOCUS_RING}`}
          >
            <BookOpen size={14} /> Learn more
          </Link>
        )}
      </div>

      <Section title="Business impact">{opp.businessImpact}</Section>
      <Section title="Root cause">{opp.rootCause}</Section>
      <Section title="Current manual process">{opp.currentProcess}</Section>
      <Section title="Recommended AI solution">{opp.recommendedSolution}</Section>
      <Section title="Recommended LLM">{opp.recommendedLLM}</Section>
      <Section title="Recommended tools">{opp.recommendedTools.join(", ")}</Section>

      {opp.score && (
        <div className="mb-8">
          <h2 className="text-sm font-medium text-gray-700 mb-3">Score breakdown</h2>
          <div className="grid grid-cols-2 gap-2">
            {Object.entries(SCORE_LABELS).map(([key, label]) => (
              <div key={key} className="flex items-center justify-between bg-white border border-gray-200 rounded-md px-3 py-2 text-sm">
                <span className="text-gray-600">{label}</span>
                <span className="text-gray-900 font-medium tabular-nums">{(opp.score as any)[key]}/10</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {opp.servicePackage && (
        <div className="mb-8">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-medium text-gray-700">Sellable service package</h2>
            <Link
              href={`/dashboard/opportunities/${opp.id}/proposal`}
              className={`flex items-center gap-1.5 text-xs text-brand-700 hover:text-brand-700 transition-colors duration-150 rounded ${FOCUS_RING}`}
            >
              <FileText size={14} /> View proposal
            </Link>
          </div>
          <Card className="p-5 space-y-4">
            <div>
              <p className="text-base font-semibold text-gray-900">{opp.servicePackage.name}</p>
              <p className="text-xs text-gray-500">{opp.servicePackage.targetIndustry}</p>
            </div>
            <p className="text-sm text-gray-700">{opp.servicePackage.description}</p>
            <Section title="Pricing">{opp.servicePackage.pricing}</Section>
            <Section title="Pitch">{opp.servicePackage.pitch}</Section>
            <Section title="Deliverables">{opp.servicePackage.deliverables.join(", ")}</Section>
            <div>
              <h3 className="text-xs uppercase tracking-wide text-gray-500 mb-1.5">Cold email draft</h3>
              <pre className="whitespace-pre-wrap text-sm text-gray-700 bg-gray-50 border border-gray-200 rounded-md p-3 font-sans">
                {opp.servicePackage.coldEmail}
              </pre>
            </div>
          </Card>
        </div>
      )}

      {opp.signal && (
        <Section title="Source signal">
          <a href={opp.signal.url} target="_blank" rel="noreferrer" className="text-brand-600 hover:text-brand-800 break-all">
            {opp.signal.title}
          </a>
        </Section>
      )}

      <OpportunityChat opportunityId={opp.id} />
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-5">
      <h2 className="text-xs uppercase tracking-wide text-gray-500 mb-1.5">{title}</h2>
      <p className="text-sm text-gray-700 leading-relaxed">{children}</p>
    </div>
  );
}

function ActionButton({
  active,
  onClick,
  icon: Icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon: any;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm border transition-colors duration-150 cursor-pointer ${FOCUS_RING} ${
        active ? "bg-brand-600/15 border-brand-600/40 text-brand-700" : "border-gray-200 text-gray-600 hover:text-gray-900"
      }`}
    >
      <Icon size={14} />
      {children}
    </button>
  );
}
