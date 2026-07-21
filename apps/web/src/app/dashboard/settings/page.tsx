"use client";

import { useEffect, useState } from "react";
import { api, WorkflowConfig } from "@/lib/api";
import { Card, FOCUS_RING } from "@/components/ui";

const CADENCES = ["DAILY", "WEEKLY", "MONTHLY"] as const;
const COMPLEXITY_LEVELS = ["low", "medium", "high"] as const;

const WEBHOOK_PAYLOAD_EXAMPLE = `{
  "event": "opportunity.interested",
  "timestamp": "2026-07-21T12:00:00.000Z",
  "opportunity": {
    "id": "b6f1...",
    "workspaceId": "8dad...",
    "problemSummary": "Manual invoice reconciliation",
    "businessImpact": "15 hours/week lost",
    "rootCause": "No integration between the billing tool and the ERP",
    "currentProcess": "Finance re-enters every invoice by hand",
    "recommendedSolution": "Automated invoice-to-ERP sync",
    "recommendedLLM": "claude-sonnet-5",
    "recommendedTools": ["Zapier"],
    "complexity": "low" | "medium" | "high",
    "estDevTime": "2 weeks",
    "status": "INTERESTED",
    "createdAt": "2026-07-14T09:00:00.000Z",
    "updatedAt": "2026-07-21T12:00:00.000Z",
    "signalId": "a1c2..." | null,
    "companyId": "9e4f..." | null,
    "score": {
      "demand": 8, "competition": 7, "profitability": 8, "easeOfImplementation": 6,
      "aiReadiness": 9, "recurringRevenue": 7, "scalability": 8, "marketGrowth": 6,
      "urgency": 7, "salesDifficulty": 5, "totalScore": 71
    } | null,
    "servicePackage": {
      "name": "Invoice Autopilot",
      "description": "...", "targetIndustry": "...", "pricing": "$5,000 one-time",
      "pitch": "...", "coldEmail": "...", "deliverables": ["..."]
    } | null,
    "signal": {
      "source": "hackernews", "url": "https://...", "title": "...",
      "content": "...", "capturedAt": "2026-07-14T08:00:00.000Z"
    } | null,
    "company": {
      "id": "9e4f...", "name": "Acme Inc", "domain": "acme.com" | null,
      "profile": { ... } | null, "aiMaturityScore": 62 | null,
      "lastAnalyzedAt": "2026-07-10T00:00:00.000Z" | null
    } | null
  }
}`;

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

  const [opportunityWebhookUrl, setOpportunityWebhookUrl] = useState<string | null>(null);
  const [opportunityWebhookDraft, setOpportunityWebhookDraft] = useState("");
  const [savingOpportunityWebhook, setSavingOpportunityWebhook] = useState(false);
  const [showPayloadShape, setShowPayloadShape] = useState(false);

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
      .getOpportunityWebhook()
      .then((w) => {
        setOpportunityWebhookUrl(w.opportunityWebhookUrl);
        setOpportunityWebhookDraft(w.opportunityWebhookUrl ?? "");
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

  async function saveOpportunityWebhook() {
    setSavingOpportunityWebhook(true);
    setError(null);
    try {
      const updated = await api.settings.updateOpportunityWebhook(opportunityWebhookDraft.trim());
      setOpportunityWebhookUrl(updated.opportunityWebhookUrl);
      setOpportunityWebhookDraft(updated.opportunityWebhookUrl ?? "");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSavingOpportunityWebhook(false);
    }
  }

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
        <h2 className="text-sm font-medium text-gray-800 mb-1">Outgoing opportunity webhook</h2>
        <p className="text-xs text-gray-500 mb-4">
          Paste any URL (Zapier, Make, a Notion/Airtable/HubSpot automation, or your own endpoint) and it will
          receive a POST request every time an opportunity is marked Interested.
        </p>

        <div className="flex items-end gap-2 mb-2">
          <div className="flex-1">
            <label className="block text-xs uppercase tracking-wide text-gray-500 mb-1.5">Webhook URL</label>
            <input
              type="url"
              value={opportunityWebhookDraft}
              disabled={savingOpportunityWebhook}
              onChange={(e) => setOpportunityWebhookDraft(e.target.value)}
              placeholder="https://hooks.zapier.com/hooks/catch/..."
              className={`w-full bg-gray-50 border border-gray-200 rounded-md px-3 py-1.5 text-sm text-gray-900 ${FOCUS_RING}`}
            />
          </div>
          <button
            onClick={saveOpportunityWebhook}
            disabled={savingOpportunityWebhook || opportunityWebhookDraft.trim() === (opportunityWebhookUrl ?? "")}
            className={`text-xs px-3 py-1.5 rounded-full border border-gray-200 text-gray-600 hover:text-gray-900 transition-colors duration-150 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`}
          >
            Save
          </button>
        </div>
        {!opportunityWebhookUrl && (
          <p className="text-xs text-gray-500 mb-2">No webhook set — nothing fires until one is saved.</p>
        )}

        <button
          onClick={() => setShowPayloadShape((v) => !v)}
          className={`text-xs text-gray-500 hover:text-gray-800 underline transition-colors duration-150 cursor-pointer rounded ${FOCUS_RING}`}
        >
          {showPayloadShape ? "Hide payload shape" : "Show payload shape"}
        </button>
        {showPayloadShape && (
          <pre className="mt-3 bg-gray-50 border border-gray-200 rounded-lg p-4 text-xs text-gray-700 overflow-x-auto whitespace-pre">
            {WEBHOOK_PAYLOAD_EXAMPLE}
          </pre>
        )}
      </Card>
    </div>
  );
}
