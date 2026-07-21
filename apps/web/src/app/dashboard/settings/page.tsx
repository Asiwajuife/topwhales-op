"use client";

import { useEffect, useState } from "react";
import { api, ScoreAlertConfig, WorkflowConfig } from "@/lib/api";
import { Card, FOCUS_RING } from "@/components/ui";

const CADENCES = ["DAILY", "WEEKLY", "MONTHLY"] as const;
const COMPLEXITY_LEVELS = ["low", "medium", "high"] as const;

export default function SettingsPage() {
  const [cadence, setCadence] = useState<string>("WEEKLY");
  const [enabled, setEnabled] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [workflow, setWorkflow] = useState<WorkflowConfig>({
    generateServicePackages: true,
    minScoreThreshold: 0,
    allowedComplexity: [...COMPLEXITY_LEVELS],
  });
  const [savingWorkflow, setSavingWorkflow] = useState(false);

  const [scoreAlerts, setScoreAlerts] = useState<ScoreAlertConfig>({
    scoreThreshold: 80,
    webhookEnabled: false,
    webhookUrl: null,
    emailEnabled: false,
    email: null,
  });
  const [scoreAlertDraft, setScoreAlertDraft] = useState({ scoreThreshold: 80, webhookUrl: "", email: "" });
  const [savingScoreAlerts, setSavingScoreAlerts] = useState(false);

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
    api.settings
      .getScoreAlerts()
      .then((c) => {
        setScoreAlerts(c);
        setScoreAlertDraft({ scoreThreshold: c.scoreThreshold, webhookUrl: c.webhookUrl ?? "", email: c.email ?? "" });
      })
      .catch((e) => setError(e.message));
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

  async function saveScoreAlerts(next: ScoreAlertConfig) {
    setSavingScoreAlerts(true);
    setError(null);
    try {
      const updated = await api.settings.updateScoreAlerts(next);
      setScoreAlerts(updated);
      setScoreAlertDraft({ scoreThreshold: updated.scoreThreshold, webhookUrl: updated.webhookUrl ?? "", email: updated.email ?? "" });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSavingScoreAlerts(false);
    }
  }

  const scoreAlertDraftDirty =
    scoreAlertDraft.scoreThreshold !== scoreAlerts.scoreThreshold ||
    scoreAlertDraft.webhookUrl !== (scoreAlerts.webhookUrl ?? "") ||
    scoreAlertDraft.email !== (scoreAlerts.email ?? "");

  function toggleComplexity(level: string) {
    const next = workflow.allowedComplexity.includes(level)
      ? workflow.allowedComplexity.filter((l) => l !== level)
      : [...workflow.allowedComplexity, level];
    saveWorkflow({ ...workflow, allowedComplexity: next });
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
        <h2 className="text-sm font-medium text-gray-800 mb-1">Score threshold alerts</h2>
        <p className="text-xs text-gray-500 mb-4">
          Get notified the moment an opportunity scores at or above this threshold — no need to wait for the weekly digest.
        </p>

        <div className="mb-4">
          <label className="block text-xs uppercase tracking-wide text-gray-500 mb-1.5">
            Alert threshold ({scoreAlertDraft.scoreThreshold}/100)
          </label>
          <input
            type="number"
            min={0}
            max={100}
            value={scoreAlertDraft.scoreThreshold}
            disabled={savingScoreAlerts}
            onChange={(e) => setScoreAlertDraft({ ...scoreAlertDraft, scoreThreshold: Number(e.target.value) })}
            className={`w-24 rounded-md bg-gray-50 border border-gray-200 px-3 py-1.5 text-sm text-gray-900 ${FOCUS_RING}`}
          />
        </div>

        <div className="mb-4">
          <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer mb-2">
            <input
              type="checkbox"
              checked={scoreAlerts.webhookEnabled}
              disabled={savingScoreAlerts}
              onChange={(e) =>
                saveScoreAlerts({ ...scoreAlerts, ...scoreAlertDraft, webhookEnabled: e.target.checked })
              }
              className={`rounded border-gray-300 bg-gray-100 cursor-pointer ${FOCUS_RING}`}
            />
            Send to Slack / Discord webhook
          </label>
          <input
            type="url"
            value={scoreAlertDraft.webhookUrl}
            disabled={savingScoreAlerts}
            onChange={(e) => setScoreAlertDraft({ ...scoreAlertDraft, webhookUrl: e.target.value })}
            placeholder="https://hooks.slack.com/services/... or https://discord.com/api/webhooks/..."
            className={`w-full rounded-md bg-gray-50 border border-gray-200 px-3 py-1.5 text-sm text-gray-900 ${FOCUS_RING}`}
          />
        </div>

        <div className="mb-4">
          <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer mb-2">
            <input
              type="checkbox"
              checked={scoreAlerts.emailEnabled}
              disabled={savingScoreAlerts}
              onChange={(e) =>
                saveScoreAlerts({ ...scoreAlerts, ...scoreAlertDraft, emailEnabled: e.target.checked })
              }
              className={`rounded border-gray-300 bg-gray-100 cursor-pointer ${FOCUS_RING}`}
            />
            Send by email
          </label>
          <input
            type="email"
            value={scoreAlertDraft.email}
            disabled={savingScoreAlerts}
            onChange={(e) => setScoreAlertDraft({ ...scoreAlertDraft, email: e.target.value })}
            placeholder="you@example.com"
            className={`w-full rounded-md bg-gray-50 border border-gray-200 px-3 py-1.5 text-sm text-gray-900 ${FOCUS_RING}`}
          />
        </div>

        <button
          onClick={() => saveScoreAlerts({ ...scoreAlerts, ...scoreAlertDraft })}
          disabled={savingScoreAlerts || !scoreAlertDraftDirty}
          className={`text-xs px-3 py-1.5 rounded-full border border-gray-200 text-gray-600 hover:text-gray-900 transition-colors duration-150 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`}
        >
          Save
        </button>
      </Card>
    </div>
  );
}
