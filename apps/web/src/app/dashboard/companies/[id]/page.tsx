"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { api, Company, Opportunity } from "@/lib/api";
import { ScorePill } from "@/components/score-pill";
import { CardLink, Skeleton } from "@/components/ui";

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
