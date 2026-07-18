"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Bookmark,
  BookOpen,
  CheckCircle2,
  Circle,
  FileText,
  GraduationCap,
  Lightbulb,
  Sparkles,
  Youtube,
} from "lucide-react";
import { api, LearningRoadmap, NextStepsResult, Opportunity, RoadmapResource } from "@/lib/api";
import { Card, Skeleton, FOCUS_RING } from "@/components/ui";
import { ScorePill } from "@/components/score-pill";

const RESOURCE_ICON: Record<RoadmapResource["type"], any> = {
  ARTICLE: FileText,
  DOCUMENTATION: BookOpen,
  COURSE: GraduationCap,
  TUTORIAL: Lightbulb,
  YOUTUBE: Youtube,
};

const FREELANCE_PLATFORMS = ["Upwork", "Fiverr", "Contra", "Toptal"];

export default function RoadmapPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [opp, setOpp] = useState<Opportunity | null>(null);
  const [roadmap, setRoadmap] = useState<LearningRoadmap | null>(null);
  const [nextSteps, setNextSteps] = useState<NextStepsResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [savedOnly, setSavedOnly] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api.opportunities.get(id), api.roadmap.get(id)])
      .then(([o, r]) => {
        setOpp(o);
        setRoadmap(r);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    if (roadmap) api.roadmap.nextSteps(id).then(setNextSteps).catch(() => {});
  }, [roadmap, id]);

  async function handleGenerate() {
    setGenerating(true);
    setError(null);
    try {
      const r = await api.roadmap.generate(id);
      setRoadmap(r);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setGenerating(false);
    }
  }

  async function toggleMilestone(milestoneId: string, completed: boolean) {
    if (!roadmap) return;
    setRoadmap({
      ...roadmap,
      milestones: roadmap.milestones.map((m) => (m.id === milestoneId ? { ...m, completed } : m)),
    });
    await api.roadmap.toggleMilestone(milestoneId, completed);
  }

  async function toggleResource(resourceId: string, saved: boolean, milestoneId?: string) {
    if (!roadmap) return;
    if (milestoneId) {
      setRoadmap({
        ...roadmap,
        milestones: roadmap.milestones.map((m) =>
          m.id === milestoneId
            ? { ...m, resources: m.resources.map((r) => (r.id === resourceId ? { ...r, saved } : r)) }
            : m,
        ),
      });
    } else {
      setRoadmap({
        ...roadmap,
        resources: roadmap.resources.map((r) => (r.id === resourceId ? { ...r, saved } : r)),
      });
    }
    await api.roadmap.toggleResource(resourceId, saved);
  }

  if (error) return <p className="p-8 text-sm text-red-600">{error}</p>;
  if (loading)
    return (
      <div className="p-8 max-w-3xl space-y-3">
        <Skeleton className="h-6 w-1/2" />
        <Skeleton className="h-64" />
      </div>
    );
  if (!opp) return <p className="p-8 text-sm text-gray-500">Opportunity not found.</p>;

  return (
    <div className="p-8 max-w-3xl animate-fade-in">
      <button
        onClick={() => router.back()}
        className={`flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-800 transition-colors duration-150 mb-6 cursor-pointer rounded ${FOCUS_RING}`}
      >
        <ArrowLeft size={14} /> Back
      </button>

      <div className="flex items-start justify-between gap-4 mb-8">
        <div>
          <p className="text-xs uppercase tracking-wide text-gray-500">Learning roadmap</p>
          <h1 className="text-xl font-semibold text-gray-900 tracking-tight mt-1">{opp.problemSummary}</h1>
        </div>
        <ScorePill score={opp.score?.totalScore ?? 0} />
      </div>

      {opp.status !== "INTERESTED" && (
        <Card className="p-6 text-sm text-gray-600">
          Mark this opportunity <span className="text-gray-800 font-medium">Interested</span> first to generate a
          roadmap.{" "}
          <Link href={`/dashboard/opportunities/${id}`} className={`text-brand-700 hover:text-brand-700 rounded ${FOCUS_RING}`}>
            Go to opportunity
          </Link>
        </Card>
      )}

      {opp.status === "INTERESTED" && !roadmap && (
        <Card className="p-8 text-center">
          <Sparkles className="mx-auto text-brand-600 mb-3" size={28} />
          <p className="text-sm text-gray-700 mb-4">
            Generate a beginner-to-advanced learning roadmap, curated resources, and monetization guidance for this
            opportunity.
          </p>
          <button
            onClick={handleGenerate}
            disabled={generating}
            className={`rounded-full bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white text-sm font-medium px-4 py-2 transition-colors duration-150 cursor-pointer ${FOCUS_RING}`}
          >
            {generating ? "Claude is building your roadmap — up to 20s..." : "Generate roadmap"}
          </button>
        </Card>
      )}

      {roadmap && (
        <div className="space-y-8">
          <Card className="p-6">
            <p className="text-sm text-gray-700 leading-relaxed mb-4">{roadmap.overallSummary}</p>
            <div className="flex items-center gap-2 text-xs text-gray-500">
              <span className="rounded-full bg-gray-100 px-2.5 py-1 text-gray-700 font-medium">
                {roadmap.estimatedTimeToProficiency} to proficiency
              </span>
            </div>
          </Card>

          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium text-gray-700">Milestones</h2>
            <label className={`flex items-center gap-2 text-xs text-gray-600 cursor-pointer rounded ${FOCUS_RING}`}>
              <input
                type="checkbox"
                checked={savedOnly}
                onChange={(e) => setSavedOnly(e.target.checked)}
                className="rounded border-gray-300 bg-gray-100 cursor-pointer"
              />
              Saved resources only
            </label>
          </div>

          <div className="space-y-4">
            {roadmap.milestones.map((m) => (
              <Card key={m.id} className="p-5">
                <div className="flex items-start gap-3">
                  <button
                    onClick={() => toggleMilestone(m.id, !m.completed)}
                    className={`shrink-0 mt-0.5 cursor-pointer rounded-full ${FOCUS_RING}`}
                    aria-label={m.completed ? "Mark incomplete" : "Mark complete"}
                  >
                    {m.completed ? (
                      <CheckCircle2 size={18} className="text-emerald-700" />
                    ) : (
                      <Circle size={18} className="text-gray-400" />
                    )}
                  </button>
                  <div className="flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className={`text-sm font-medium ${m.completed ? "text-gray-500 line-through" : "text-gray-900"}`}>
                        {m.order + 1}. {m.title}
                      </p>
                      <span className="shrink-0 text-xs text-gray-500">{m.estimatedTime}</span>
                    </div>
                    <p className="text-sm text-gray-600 mt-1.5 leading-relaxed">{m.description}</p>

                    {m.exercises.length > 0 && (
                      <div className="mt-3">
                        <h4 className="text-xs uppercase tracking-wide text-gray-500 mb-1.5">Exercises</h4>
                        <ul className="list-disc list-inside text-sm text-gray-700 space-y-1">
                          {m.exercises.map((ex, i) => (
                            <li key={i}>{ex}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {m.resources.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {m.resources
                          .filter((r) => !savedOnly || r.saved)
                          .map((r) => (
                            <ResourceChip key={r.id} resource={r} onToggleSave={(saved) => toggleResource(r.id, saved, m.id)} />
                          ))}
                      </div>
                    )}
                  </div>
                </div>
              </Card>
            ))}
          </div>

          {roadmap.resources.length > 0 && (
            <div>
              <h2 className="text-sm font-medium text-gray-700 mb-3">More resources</h2>
              <div className="flex flex-wrap gap-2">
                {roadmap.resources
                  .filter((r) => !savedOnly || r.saved)
                  .map((r) => (
                    <ResourceChip key={r.id} resource={r} onToggleSave={(saved) => toggleResource(r.id, saved)} />
                  ))}
              </div>
            </div>
          )}

          <div>
            <h2 className="text-sm font-medium text-gray-700 mb-3">Monetization</h2>
            <Card className="p-5 space-y-4">
              <p className="text-sm text-gray-700 leading-relaxed">{roadmap.monetizationGuidance}</p>
              <div>
                <h4 className="text-xs uppercase tracking-wide text-gray-500 mb-1.5">Freelance platforms</h4>
                <div className="flex flex-wrap gap-2">
                  {FREELANCE_PLATFORMS.map((p) => (
                    <span key={p} className="text-xs rounded-full bg-gray-100 px-2.5 py-1 text-gray-700">
                      {p}
                    </span>
                  ))}
                </div>
              </div>
              {roadmap.careerPaths.length > 0 && (
                <div>
                  <h4 className="text-xs uppercase tracking-wide text-gray-500 mb-1.5">Career paths</h4>
                  <ul className="list-disc list-inside text-sm text-gray-700 space-y-1">
                    {roadmap.careerPaths.map((c, i) => (
                      <li key={i}>{c}</li>
                    ))}
                  </ul>
                </div>
              )}
              {roadmap.businessIdeas.length > 0 && (
                <div>
                  <h4 className="text-xs uppercase tracking-wide text-gray-500 mb-1.5">Business ideas</h4>
                  <ul className="list-disc list-inside text-sm text-gray-700 space-y-1">
                    {roadmap.businessIdeas.map((b, i) => (
                      <li key={i}>{b}</li>
                    ))}
                  </ul>
                </div>
              )}
            </Card>
          </div>

          {nextSteps && (nextSteps.nextMilestone || nextSteps.relatedOpportunities.length > 0) && (
            <div>
              <h2 className="text-sm font-medium text-gray-700 mb-3">Next steps</h2>
              <Card className="p-5 space-y-3">
                {nextSteps.nextMilestone && (
                  <p className="text-sm text-gray-700">
                    Continue with: <span className="text-gray-900 font-medium">{nextSteps.nextMilestone.title}</span>
                  </p>
                )}
                {nextSteps.relatedOpportunities.map((ro) => (
                  <Link
                    key={ro.id}
                    href={`/dashboard/opportunities/${ro.id}`}
                    className={`block text-sm text-brand-700 hover:text-brand-700 rounded ${FOCUS_RING}`}
                  >
                    {ro.problemSummary} →
                  </Link>
                ))}
              </Card>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ResourceChip({ resource, onToggleSave }: { resource: RoadmapResource; onToggleSave: (saved: boolean) => void }) {
  const Icon = RESOURCE_ICON[resource.type];
  return (
    <div className="flex items-center gap-1.5 rounded-full border border-gray-200 bg-gray-50 pl-2.5 pr-1.5 py-1.5 text-xs">
      <Icon size={13} className="text-gray-500 shrink-0" />
      <a
        href={resource.url}
        target="_blank"
        rel="noreferrer"
        className={`text-gray-700 hover:text-brand-800 transition-colors duration-150 rounded ${FOCUS_RING}`}
      >
        {resource.title}
      </a>
      <button
        onClick={() => onToggleSave(!resource.saved)}
        className={`ml-1 shrink-0 cursor-pointer rounded ${FOCUS_RING}`}
        aria-label={resource.saved ? "Unsave resource" : "Save resource"}
      >
        <Bookmark size={13} className={resource.saved ? "text-brand-600 fill-brand-400" : "text-gray-400"} />
      </button>
    </div>
  );
}
