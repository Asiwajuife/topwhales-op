"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bookmark, BookOpen, Trash2, X } from "lucide-react";
import { api, Opportunity } from "@/lib/api";
import { Card, Skeleton, FOCUS_RING } from "@/components/ui";
import { ScorePill } from "@/components/score-pill";

const STATUS_FILTERS = ["NEW", "INTERESTED", "NOT_INTERESTED"] as const;

export default function OpportunityFeedPage() {
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [deleting, setDeleting] = useState(false);

  function load() {
    setLoading(true);
    api.opportunities
      .list(statusFilter || undefined)
      .then((page) => {
        setOpportunities(page.items);
        setNextCursor(page.nextCursor);
        setSelected(new Set());
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }

  async function loadMore() {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    setError(null);
    try {
      const page = await api.opportunities.list(statusFilter || undefined, nextCursor);
      setOpportunities((prev) => [...prev, ...page.items]);
      setNextCursor(page.nextCursor);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoadingMore(false);
    }
  }

  useEffect(load, [statusFilter]);

  async function setStatus(id: string, status: "INTERESTED" | "NOT_INTERESTED") {
    const updated = await api.opportunities.updateStatus(id, status);
    setOpportunities((prev) => prev.map((o) => (o.id === id ? updated : o)));
  }

  function toggleSelected(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectAll() {
    setSelected((prev) => (prev.size === opportunities.length ? new Set() : new Set(opportunities.map((o) => o.id))));
  }

  async function handleDeleteSelected() {
    if (selected.size === 0) return;
    if (!confirm(`Delete ${selected.size} selected opportunit${selected.size === 1 ? "y" : "ies"}? This cannot be undone.`)) return;
    setDeleting(true);
    setError(null);
    try {
      await api.opportunities.bulkDelete(Array.from(selected));
      load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setDeleting(false);
    }
  }

  async function handleDeleteAll() {
    if (opportunities.length === 0) return;
    if (!confirm(`Delete all ${opportunities.length} opportunities currently shown? This cannot be undone.`)) return;
    setDeleting(true);
    setError(null);
    try {
      await api.opportunities.bulkDelete(opportunities.map((o) => o.id));
      load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="p-8 max-w-5xl animate-fade-in">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900 tracking-tight">Live Opportunity Feed</h1>
          <p className="text-xs text-gray-500 mt-1">Ranked by score.</p>
        </div>
        <div className="flex gap-2">
          <FilterButton active={statusFilter === ""} onClick={() => setStatusFilter("")}>
            All
          </FilterButton>
          {STATUS_FILTERS.map((s) => (
            <FilterButton key={s} active={statusFilter === s} onClick={() => setStatusFilter(s)}>
              {s.replace("_", " ")}
            </FilterButton>
          ))}
        </div>
      </div>

      {error && <p className="text-sm text-red-600 mb-4">{error}</p>}

      {!loading && opportunities.length > 0 && (
        <div className="flex items-center justify-between mb-4">
          <label className={`flex items-center gap-2 text-xs text-gray-600 cursor-pointer rounded ${FOCUS_RING}`}>
            <input
              type="checkbox"
              checked={selected.size === opportunities.length}
              onChange={toggleSelectAll}
              className="rounded border-gray-300 bg-gray-100 cursor-pointer"
            />
            {selected.size > 0 ? `${selected.size} selected` : "Select all"}
          </label>
          <div className="flex items-center gap-2">
            {selected.size > 0 && (
              <button
                onClick={handleDeleteSelected}
                disabled={deleting}
                className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium border border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-50 transition-colors duration-150 cursor-pointer ${FOCUS_RING}`}
              >
                <Trash2 size={13} /> Delete selected ({selected.size})
              </button>
            )}
            <button
              onClick={handleDeleteAll}
              disabled={deleting}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium border border-gray-200 text-gray-500 hover:bg-gray-100 hover:text-red-600 disabled:opacity-50 transition-colors duration-150 cursor-pointer ${FOCUS_RING}`}
            >
              <Trash2 size={13} /> Delete all
            </button>
          </div>
        </div>
      )}

      {!loading && opportunities.length === 0 && (
        <p className="text-sm text-gray-500">
          No opportunities yet. Trigger a research run from the Executive Dashboard.
        </p>
      )}

      <div className="grid gap-3">
        {loading &&
          Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[96px]" />)}
        {!loading &&
          opportunities.map((opp) => (
            <Card key={opp.id} className="p-5">
              <div className="flex items-start gap-3">
                <input
                  type="checkbox"
                  checked={selected.has(opp.id)}
                  onChange={() => toggleSelected(opp.id)}
                  className={`mt-1 shrink-0 rounded border-gray-300 bg-gray-100 cursor-pointer ${FOCUS_RING}`}
                  aria-label="Select opportunity"
                />
                <div className="flex-1 flex items-start justify-between gap-4">
                  <Link
                    href={`/dashboard/opportunities/${opp.id}`}
                    className={`flex-1 rounded ${FOCUS_RING}`}
                  >
                    <p className="text-sm font-medium text-gray-900 hover:text-brand-800 transition-colors duration-150 line-clamp-2">
                      {opp.problemSummary}
                    </p>
                    <p className="text-xs text-gray-500 mt-1.5">
                      {opp.signal?.source ?? "company analysis"} · {opp.complexity} complexity · {opp.estDevTime}
                    </p>
                  </Link>
                  <ScorePill score={opp.score?.totalScore ?? 0} />
                </div>
              </div>

              <div className="flex items-center gap-2 mt-4 pl-7">
                <CardActionButton
                  active={opp.status === "INTERESTED"}
                  onClick={() => setStatus(opp.id, "INTERESTED")}
                  icon={Bookmark}
                >
                  Interested
                </CardActionButton>
                <CardActionButton
                  active={opp.status === "NOT_INTERESTED"}
                  onClick={() => setStatus(opp.id, "NOT_INTERESTED")}
                  icon={X}
                >
                  Not interested
                </CardActionButton>
                {opp.status === "INTERESTED" && (
                  <Link
                    href={`/dashboard/opportunities/${opp.id}/roadmap`}
                    className={`flex items-center gap-1.5 ml-auto rounded-full px-3 py-1.5 text-xs font-medium text-brand-700 hover:text-brand-700 transition-colors duration-150 ${FOCUS_RING}`}
                  >
                    <BookOpen size={13} /> Learn more
                  </Link>
                )}
              </div>
            </Card>
          ))}
      </div>

      {!loading && nextCursor && (
        <div className="flex justify-center mt-5">
          <button
            onClick={loadMore}
            disabled={loadingMore}
            className={`rounded-full px-4 py-2 text-xs font-medium border border-gray-200 text-gray-600 hover:bg-gray-100 disabled:opacity-50 transition-colors duration-150 cursor-pointer ${FOCUS_RING}`}
          >
            {loadingMore ? "Loading..." : "Load more"}
          </button>
        </div>
      )}
    </div>
  );
}

function FilterButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`text-xs px-3 py-1.5 rounded-full border transition-colors duration-150 cursor-pointer ${FOCUS_RING} ${
        active ? "bg-brand-600/15 border-brand-600/40 text-brand-700" : "border-gray-200 text-gray-600 hover:text-gray-900"
      }`}
    >
      {children}
    </button>
  );
}

function CardActionButton({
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
      className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs border transition-colors duration-150 cursor-pointer ${FOCUS_RING} ${
        active ? "bg-brand-600/15 border-brand-600/40 text-brand-700" : "border-gray-200 text-gray-600 hover:text-gray-900"
      }`}
    >
      <Icon size={13} />
      {children}
    </button>
  );
}
