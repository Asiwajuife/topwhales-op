"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { api, WorkflowConfig } from "@/lib/api";
import { Card, FOCUS_RING } from "@/components/ui";

const CADENCES = ["DAILY", "WEEKLY", "MONTHLY"] as const;
const COMPLEXITY_LEVELS = ["low", "medium", "high"] as const;
const SOURCE_TOGGLES = [
  { key: "hackerNewsEnabled", label: "Hacker News" },
  { key: "redditEnabled", label: "Reddit" },
  { key: "githubEnabled", label: "GitHub" },
  { key: "rssEnabled", label: "RSS feeds" },
] as const satisfies readonly { key: keyof WorkflowConfig; label: string }[];

export default function SettingsPage() {
  const [cadence, setCadence] = useState<string>("WEEKLY");
  const [enabled, setEnabled] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [workflow, setWorkflow] = useState<WorkflowConfig>({
    generateServicePackages: true,
    minScoreThreshold: 0,
    allowedComplexity: [...COMPLEXITY_LEVELS],
    searchQueries: [],
    trackedRssFeeds: [],
    hackerNewsEnabled: true,
    redditEnabled: true,
    githubEnabled: true,
    rssEnabled: true,
  });
  const [savingWorkflow, setSavingWorkflow] = useState(false);

  useEffect(() => {
    api.settings
      .getSchedule()
      .then((s) => {
        if (s) {
          setCadence(s.cadence);
          setEnabled(s.enabled);
        }
      })
      .catch((e) => setError(e.message));
    api.settings.getWorkflow().then(setWorkflow).catch((e) => setError(e.message));
  }, []);

  async function save(nextCadence: string, nextEnabled: boolean) {
    setSaving(true);
    setError(null);
    try {
      await api.settings.updateSchedule({ cadence: nextCadence, enabled: nextEnabled });
      setCadence(nextCadence);
      setEnabled(nextEnabled);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function saveWorkflow(next: WorkflowConfig) {
    setSavingWorkflow(true);
    setError(null);
    try {
      const updated = await api.settings.updateWorkflow(next);
      setWorkflow(updated);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSavingWorkflow(false);
    }
  }

  function toggleComplexity(level: string) {
    const next = workflow.allowedComplexity.includes(level)
      ? workflow.allowedComplexity.filter((l) => l !== level)
      : [...workflow.allowedComplexity, level];
    saveWorkflow({ ...workflow, allowedComplexity: next });
  }

  function addSearchQuery(query: string) {
    if (workflow.searchQueries.includes(query)) return;
    saveWorkflow({ ...workflow, searchQueries: [...workflow.searchQueries, query] });
  }

  function removeSearchQuery(query: string) {
    saveWorkflow({ ...workflow, searchQueries: workflow.searchQueries.filter((q) => q !== query) });
  }

  function addRssFeed(url: string) {
    if (workflow.trackedRssFeeds.includes(url)) return;
    saveWorkflow({ ...workflow, trackedRssFeeds: [...workflow.trackedRssFeeds, url] });
  }

  function removeRssFeed(url: string) {
    saveWorkflow({ ...workflow, trackedRssFeeds: workflow.trackedRssFeeds.filter((f) => f !== url) });
  }

  return (
    <div className="p-8 max-w-2xl animate-fade-in">
      <h1 className="text-2xl font-semibold text-gray-900 tracking-tight mb-6">Settings</h1>

      {error && <p className="text-sm text-red-600 mb-4">{error}</p>}

      <Card className="p-6">
        <h2 className="text-sm font-medium text-gray-800 mb-1">Research schedule</h2>
        <p className="text-xs text-gray-500 mb-4">How often the autonomous research engine sweeps for new opportunities.</p>

        <div className="flex items-center gap-2 mb-4">
          {CADENCES.map((c) => (
            <button
              key={c}
              disabled={saving}
              onClick={() => save(c, enabled)}
              className={`text-xs px-3 py-1.5 rounded-full border transition-colors duration-150 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING} ${
                cadence === c ? "bg-brand-600/15 border-brand-600/40 text-brand-700" : "border-gray-200 text-gray-600 hover:text-gray-900"
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
          <input
            type="checkbox"
            checked={enabled}
            disabled={saving}
            onChange={(e) => save(cadence, e.target.checked)}
            className={`rounded border-gray-300 bg-gray-100 cursor-pointer ${FOCUS_RING}`}
          />
          Scheduled research enabled
        </label>
      </Card>

      <Card className="p-6 mt-6">
        <h2 className="text-sm font-medium text-gray-800 mb-1">Pipeline rules</h2>
        <p className="text-xs text-gray-500 mb-4">
          Control what the research pipeline creates and packages on each run.
        </p>

        <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer mb-4">
          <input
            type="checkbox"
            checked={workflow.generateServicePackages}
            disabled={savingWorkflow}
            onChange={(e) => saveWorkflow({ ...workflow, generateServicePackages: e.target.checked })}
            className={`rounded border-gray-300 bg-gray-100 cursor-pointer ${FOCUS_RING}`}
          />
          Generate sellable service packages for every opportunity
        </label>

        <div className="mb-4">
          <label className="block text-xs uppercase tracking-wide text-gray-500 mb-1.5">
            Minimum score threshold ({workflow.minScoreThreshold}/100)
          </label>
          <input
            type="number"
            min={0}
            max={100}
            value={workflow.minScoreThreshold}
            disabled={savingWorkflow}
            onChange={(e) => saveWorkflow({ ...workflow, minScoreThreshold: Number(e.target.value) })}
            className={`w-24 rounded-md bg-gray-50 border border-gray-200 px-3 py-1.5 text-sm text-gray-900 ${FOCUS_RING}`}
          />
          <p className="text-xs text-gray-500 mt-1">Opportunities scoring below this are not created.</p>
        </div>

        <div>
          <label className="block text-xs uppercase tracking-wide text-gray-500 mb-1.5">Allowed complexity</label>
          <div className="flex items-center gap-2">
            {COMPLEXITY_LEVELS.map((level) => (
              <button
                key={level}
                disabled={savingWorkflow}
                onClick={() => toggleComplexity(level)}
                className={`text-xs px-3 py-1.5 rounded-full border transition-colors duration-150 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING} ${
                  workflow.allowedComplexity.includes(level)
                    ? "bg-brand-600/15 border-brand-600/40 text-brand-700"
                    : "border-gray-200 text-gray-600 hover:text-gray-900"
                }`}
              >
                {level}
              </button>
            ))}
          </div>
        </div>
      </Card>

      <Card className="p-6 mt-6">
        <h2 className="text-sm font-medium text-gray-800 mb-1">Signal sources</h2>
        <p className="text-xs text-gray-500 mb-4">Control what the research pipeline searches and where it looks.</p>

        <div className="flex flex-wrap items-center gap-4 mb-5">
          {SOURCE_TOGGLES.map(({ key, label }) => (
            <label key={key} className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
              <input
                type="checkbox"
                checked={workflow[key] as boolean}
                disabled={savingWorkflow}
                onChange={() => saveWorkflow({ ...workflow, [key]: !workflow[key] })}
                className={`rounded border-gray-300 bg-gray-100 cursor-pointer ${FOCUS_RING}`}
              />
              {label}
            </label>
          ))}
        </div>

        <EditableList
          label="Search queries"
          hint="Terms swept across Hacker News, Reddit, GitHub, and Google News on every market run."
          items={workflow.searchQueries}
          onAdd={addSearchQuery}
          onRemove={removeSearchQuery}
          placeholder="e.g. hiring manual process"
          disabled={savingWorkflow}
        />

        <EditableList
          label="Tracked RSS feeds"
          hint="Company blogs or press-release feeds to poll directly."
          items={workflow.trackedRssFeeds}
          onAdd={addRssFeed}
          onRemove={removeRssFeed}
          placeholder="https://example.com/feed.xml"
          disabled={savingWorkflow}
          inputType="url"
        />
      </Card>
    </div>
  );
}

function EditableList({
  label,
  hint,
  items,
  onAdd,
  onRemove,
  placeholder,
  disabled,
  inputType = "text",
}: {
  label: string;
  hint?: string;
  items: string[];
  onAdd: (value: string) => void;
  onRemove: (value: string) => void;
  placeholder: string;
  disabled?: boolean;
  inputType?: "text" | "url";
}) {
  const [value, setValue] = useState("");

  function handleAdd() {
    const trimmed = value.trim();
    if (!trimmed) return;
    onAdd(trimmed);
    setValue("");
  }

  return (
    <div className="mb-4 last:mb-0">
      <label className="block text-xs uppercase tracking-wide text-gray-500 mb-1.5">{label}</label>
      {hint && <p className="text-xs text-gray-500 mb-2">{hint}</p>}

      <div className="flex flex-wrap gap-1.5 mb-2">
        {items.length === 0 && <span className="text-xs text-gray-400 italic">None set — using defaults</span>}
        {items.map((item) => (
          <span
            key={item}
            className="flex items-center gap-1.5 rounded-full bg-gray-100 border border-gray-200 pl-3 pr-1.5 py-1 text-xs text-gray-700"
          >
            {item}
            <button
              type="button"
              onClick={() => onRemove(item)}
              disabled={disabled}
              aria-label={`Remove ${item}`}
              className={`text-gray-400 hover:text-red-600 disabled:cursor-not-allowed transition-colors duration-150 cursor-pointer rounded-full ${FOCUS_RING}`}
            >
              <X size={12} />
            </button>
          </span>
        ))}
      </div>

      <div className="flex items-center gap-2">
        <input
          type={inputType}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              handleAdd();
            }
          }}
          placeholder={placeholder}
          disabled={disabled}
          className={`flex-1 rounded-md bg-gray-50 border border-gray-200 px-3 py-1.5 text-sm text-gray-900 ${FOCUS_RING}`}
        />
        <button
          type="button"
          onClick={handleAdd}
          disabled={disabled}
          className={`rounded-full px-3 py-1.5 text-xs font-medium border border-gray-200 text-gray-600 hover:bg-gray-100 disabled:opacity-50 transition-colors duration-150 cursor-pointer ${FOCUS_RING}`}
        >
          Add
        </button>
      </div>
    </div>
  );
}
