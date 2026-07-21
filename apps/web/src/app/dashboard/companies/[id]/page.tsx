"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { api, Company, Opportunity } from "@/lib/api";
import { ScorePill } from "@/components/score-pill";
import { Card, CardLink, Skeleton } from "@/components/ui";

export default function CompanyDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [company, setCompany] = useState<(Company & { opportunities: Opportunity[] }) | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.companies.get(id).then(setCompany).catch((e) => setError(e.message));
  }, [id]);

  if (error) return <p className="p-8 text-sm text-red-600">{error}</p>;
  if (!company)
    return (
      <div className="p-8 max-w-4xl space-y-3">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-20 mt-4" />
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

      <h1 className="text-xl font-semibold text-gray-900 tracking-tight mb-1">{company.name}</h1>
      <p className="text-xs text-gray-500 mb-8">
        {company.lastAnalyzedAt ? `Last analyzed ${new Date(company.lastAnalyzedAt).toLocaleString()}` : "Analysis pending"}
      </p>

      <h2 className="text-sm font-medium text-gray-700 mb-3">AI maturity</h2>
      {company.profile ? (
        <Card className="p-5 mb-8">
          <div className="flex items-start justify-between gap-4 mb-3">
            <p className="text-sm text-gray-700 flex-1">{company.profile.summary}</p>
            {company.aiMaturityScore != null && <ScorePill score={company.aiMaturityScore} />}
          </div>
          {company.profile.rubric.length > 0 && (
            <div className="grid gap-2 mt-4">
              {company.profile.rubric.map((r) => (
                <div key={r.dimension} className="flex items-start justify-between gap-4 bg-gray-50 border border-gray-200 rounded-md px-3 py-2">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-gray-800">{r.dimension}</p>
                    <p className="text-xs text-gray-500 mt-0.5">{r.rationale}</p>
                  </div>
                  <span className="text-xs text-gray-700 font-medium tabular-nums shrink-0">
                    {r.points}/{r.maxPoints}
                  </span>
                </div>
              ))}
            </div>
          )}

          {company.profile.enrichment && (
            <div className="mt-4 bg-brand-600/5 border border-brand-600/20 rounded-md px-3 py-3">
              <p className="text-xs uppercase tracking-wide text-gray-500 mb-2">Crunchbase enrichment</p>
              <div className="grid grid-cols-2 gap-2 text-xs text-gray-700">
                <p>
                  <span className="text-gray-500">Funding raised:</span>{" "}
                  {company.profile.enrichment.fundingTotalUsd != null
                    ? `$${company.profile.enrichment.fundingTotalUsd.toLocaleString()}`
                    : "Unknown"}
                </p>
                <p>
                  <span className="text-gray-500">Employees:</span> {company.profile.enrichment.employeeRange ?? "Unknown"}
                </p>
                {company.profile.enrichment.categories.length > 0 && (
                  <p className="col-span-2">
                    <span className="text-gray-500">Categories:</span> {company.profile.enrichment.categories.join(", ")}
                  </p>
                )}
                {company.profile.enrichment.shortDescription && (
                  <p className="col-span-2">
                    <span className="text-gray-500">Description:</span> {company.profile.enrichment.shortDescription}
                  </p>
                )}
              </div>
            </div>
          )}

          <p className="text-xs text-gray-400 mt-3">
            Based on {company.profile.signalsConsidered} signal{company.profile.signalsConsidered === 1 ? "" : "s"} ·{" "}
            {new Date(company.profile.generatedAt).toLocaleString()}
          </p>
        </Card>
      ) : (
        <p className="text-sm text-gray-500 mb-8">No AI maturity assessment yet — analysis may still be running.</p>
      )}

      <h2 className="text-sm font-medium text-gray-700 mb-3">Discovered opportunities</h2>
      <div className="grid gap-3">
        {company.opportunities.map((opp) => (
          <CardLink key={opp.id} href={`/dashboard/opportunities/${opp.id}`} className="flex items-start justify-between gap-4 p-5">
            <p className="text-sm text-gray-900 flex-1">{opp.problemSummary}</p>
            <ScorePill score={opp.score?.totalScore ?? 0} />
          </CardLink>
        ))}
        {company.opportunities.length === 0 && (
          <p className="text-sm text-gray-500">No opportunities found yet — analysis may still be running.</p>
        )}
      </div>
    </div>
  );
}
