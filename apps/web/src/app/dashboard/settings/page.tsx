"use client";

import { useEffect, useState } from "react";
import { api, WorkflowConfig, WorkspaceMember, WorkspaceInvite, BillingInfo } from "@/lib/api";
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

  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [invites, setInvites] = useState<WorkspaceInvite[]>([]);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviting, setInviting] = useState(false);
  const [removingUserId, setRemovingUserId] = useState<string | null>(null);
  const isOwner = members.find((m) => m.isYou)?.role === "OWNER";

  const [billing, setBilling] = useState<BillingInfo | null>(null);
  const [billingActionLoading, setBillingActionLoading] = useState(false);

  function loadTeam() {
    api.workspace.listMembers().then(setMembers).catch((e) => setError(e.message));
  }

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
    api.billing.get().then(setBilling).catch((e) => setError(e.message));
    loadTeam();
  }, []);

  useEffect(() => {
    if (isOwner) {
      api.workspace.listInvites().then(setInvites).catch((e) => setError(e.message));
    }
  }, [isOwner]);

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

  async function sendInvite() {
    if (!inviteEmail.trim()) return;
    setInviting(true);
    setError(null);
    try {
      await api.workspace.invite(inviteEmail.trim());
      setInviteEmail("");
      const updated = await api.workspace.listInvites();
      setInvites(updated);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setInviting(false);
    }
  }

  async function removeMember(userId: string) {
    if (!confirm("Remove this member from the workspace?")) return;
    setRemovingUserId(userId);
    setError(null);
    try {
      await api.workspace.removeMember(userId);
      loadTeam();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setRemovingUserId(null);
    }
  }

  async function goToCheckout() {
    setBillingActionLoading(true);
    setError(null);
    try {
      const { url } = await api.billing.checkout();
      window.location.href = url;
    } catch (e) {
      setError((e as Error).message);
      setBillingActionLoading(false);
    }
  }

  async function goToBillingPortal() {
    setBillingActionLoading(true);
    setError(null);
    try {
      const { url } = await api.billing.portal();
      window.location.href = url;
    } catch (e) {
      setError((e as Error).message);
      setBillingActionLoading(false);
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
        <h2 className="text-sm font-medium text-gray-800 mb-1">Team</h2>
        <p className="text-xs text-gray-500 mb-4">Everyone with access to this workspace.</p>

        <div className="grid gap-2 mb-4">
          {members.map((m) => (
            <div key={m.userId} className="flex items-center justify-between gap-4 bg-gray-50 border border-gray-200 rounded-md px-3 py-2">
              <div className="min-w-0">
                <p className="text-sm text-gray-800">
                  {m.name} {m.isYou && <span className="text-xs text-gray-500">(you)</span>}
                </p>
                <p className="text-xs text-gray-500">{m.email}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`text-xs px-2.5 py-1 rounded-full border ${
                    m.role === "OWNER" ? "bg-brand-600/15 border-brand-600/40 text-brand-700" : "border-gray-200 text-gray-600"
                  }`}
                >
                  {m.role === "OWNER" ? "Owner" : "Member"}
                </span>
                {isOwner && m.role !== "OWNER" && (
                  <button
                    onClick={() => removeMember(m.userId)}
                    disabled={removingUserId === m.userId}
                    className={`text-xs text-gray-500 hover:text-red-600 underline transition-colors duration-150 cursor-pointer disabled:opacity-50 rounded ${FOCUS_RING}`}
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        {isOwner && (
          <>
            <div className="flex items-end gap-2 mb-4">
              <div className="flex-1">
                <label className="block text-xs uppercase tracking-wide text-gray-500 mb-1.5">Invite a teammate</label>
                <input
                  type="email"
                  value={inviteEmail}
                  disabled={inviting}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="teammate@example.com"
                  className={`w-full bg-gray-50 border border-gray-200 rounded-md px-3 py-1.5 text-sm text-gray-900 ${FOCUS_RING}`}
                />
              </div>
              <button
                onClick={sendInvite}
                disabled={inviting || !inviteEmail.trim()}
                className={`text-xs px-3 py-1.5 rounded-full border border-brand-600/40 bg-brand-600/15 text-brand-700 hover:bg-brand-600/25 transition-colors duration-150 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`}
              >
                Send invite
              </button>
            </div>

            {invites.length > 0 && (
              <div>
                <label className="block text-xs uppercase tracking-wide text-gray-500 mb-1.5">Pending invites</label>
                <div className="grid gap-1.5">
                  {invites.map((i) => (
                    <div key={i.id} className="flex items-center justify-between text-xs text-gray-600 bg-gray-50 border border-gray-200 rounded-md px-3 py-1.5">
                      <span>{i.email}</span>
                      <span className="text-gray-400">Sent {new Date(i.createdAt).toLocaleDateString()}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </Card>

      <Card className="p-6 mt-6">
        <h2 className="text-sm font-medium text-gray-800 mb-1">Billing</h2>
        <p className="text-xs text-gray-500 mb-4">Manage this workspace's plan.</p>

        {billing && (
          <>
            <div className="flex items-center gap-2 mb-4">
              <span
                className={`text-xs px-2.5 py-1 rounded-full border ${
                  billing.tier === "PRO" ? "bg-brand-600/15 border-brand-600/40 text-brand-700" : "border-gray-200 text-gray-600"
                }`}
              >
                {billing.tier === "PRO" ? "Pro" : "Free"}
              </span>
              {billing.status === "PAST_DUE" && (
                <span className="text-xs px-2.5 py-1 rounded-full border border-amber-300 bg-amber-50 text-amber-700">
                  Payment past due
                </span>
              )}
            </div>

            <div className="grid gap-3 mb-4 sm:grid-cols-2">
              <UsageBar label="Seats" used={billing.seatsUsed} limit={billing.seatLimit} />
              <UsageBar label="Research runs this month" used={billing.runsThisMonth} limit={billing.runLimit} />
            </div>

            {isOwner && billing.checkoutEnabled && (
              <>
                {billing.tier === "FREE" ? (
                  <button
                    onClick={goToCheckout}
                    disabled={billingActionLoading}
                    className={`text-xs px-3 py-1.5 rounded-full border border-brand-600/40 bg-brand-600/15 text-brand-700 hover:bg-brand-600/25 transition-colors duration-150 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`}
                  >
                    Upgrade to Pro
                  </button>
                ) : (
                  <button
                    onClick={goToBillingPortal}
                    disabled={billingActionLoading}
                    className={`text-xs px-3 py-1.5 rounded-full border border-gray-200 text-gray-600 hover:text-gray-900 transition-colors duration-150 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`}
                  >
                    Manage billing
                  </button>
                )}
              </>
            )}

            {isOwner && !billing.checkoutEnabled && billing.tier === "FREE" && (
              <p className="text-xs text-gray-400">Billing isn't configured on this deployment yet.</p>
            )}
          </>
        )}
      </Card>
    </div>
  );
}

function UsageBar({ label, used, limit }: { label: string; used: number; limit: number | null }) {
  const pct = limit ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  return (
    <div>
      <div className="flex items-center justify-between text-xs text-gray-600 mb-1">
        <span>{label}</span>
        <span>{limit === null ? `${used} / unlimited` : `${used} / ${limit}`}</span>
      </div>
      {limit !== null && (
        <div className="h-1.5 rounded-full bg-gray-100 overflow-hidden">
          <div
            className={`h-full rounded-full ${pct >= 100 ? "bg-red-500" : "bg-brand-600"}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      )}
    </div>
  );
}
