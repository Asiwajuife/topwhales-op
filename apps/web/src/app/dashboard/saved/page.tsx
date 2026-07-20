"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Trash2 } from "lucide-react";
import { api, Opportunity } from "@/lib/api";
import { ScorePill } from "@/components/score-pill";
import { Card, Skeleton, FOCUS_RING, UndoToast, useUndoToast } from "@/components/ui";

export default function SavedPage() {
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [deleting, setDeleting] = useState(false);
  const { toast, show, dismiss } = useUndoToast();

  function load() {
    setLoading(true);
    api.opportunities
      .list("INTERESTED")
      .then((opps) => {
        setOpportunities(opps);
        setSelected(new Set());
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }

  useEffect(load, []);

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
    setDeleting(true);
    setError(null);
    try {
      const { ids, count } = await api.opportunities.bulkDelete(Array.from(selected));
      load();
      show(`Deleted ${count} opportunit${count === 1 ? "y" : "ies"}`, async () => {
        await api.opportunities.restore(ids);
        load();
      });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setDeleting(false);
    }
  }

  async function handleDeleteAll() {
    if (opportunities.length === 0) return;
    setDeleting(true);
    setError(null);
    try {
      const { ids, count } = await api.opportunities.bulkDelete(opportunities.map((o) => o.id));
      load();
      show(`Deleted ${count} opportunit${count === 1 ? "y" : "ies"}`, async () => {
        await api.opportunities.restore(ids);
        load();
      });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="p-8 max-w-5xl animate-fade-in">
      <h1 className="text-2xl font-semibold text-gray-900 tracking-tight mb-1">Interested / Watchlist</h1>
      <p className="text-sm text-gray-600 mb-6">Opportunities you've marked Interested.</p>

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

      {!loading && opportunities.length === 0 && <p className="text-sm text-gray-500">Nothing marked Interested yet.</p>}

      <div className="grid gap-3">
        {loading && Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-[60px]" />)}
        {!loading &&
          opportunities.map((opp) => (
            <Card key={opp.id} className="flex items-start gap-3 p-5">
              <input
                type="checkbox"
                checked={selected.has(opp.id)}
                onChange={() => toggleSelected(opp.id)}
                className={`mt-1 shrink-0 rounded border-gray-300 bg-gray-100 cursor-pointer ${FOCUS_RING}`}
                aria-label="Select opportunity"
              />
              <Link href={`/dashboard/opportunities/${opp.id}`} className={`flex-1 flex items-start justify-between gap-4 rounded ${FOCUS_RING}`}>
                <p className="text-sm text-gray-900 flex-1">{opp.problemSummary}</p>
                <ScorePill score={opp.score?.totalScore ?? 0} />
              </Link>
            </Card>
          ))}
      </div>
      <UndoToast toast={toast} onDismiss={dismiss} />
    </div>
  );
}
