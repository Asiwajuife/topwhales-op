"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Printer } from "lucide-react";
import { api, Opportunity, PaymentRequest } from "@/lib/api";
import { Skeleton, FOCUS_RING } from "@/components/ui";

const BRAND_STORAGE_KEY = "aios_proposal_sender";

interface SenderInfo {
  agencyName: string;
  contactEmail: string;
}

function loadSender(): SenderInfo {
  if (typeof window === "undefined") return { agencyName: "", contactEmail: "" };
  try {
    const raw = window.localStorage.getItem(BRAND_STORAGE_KEY);
    return raw ? JSON.parse(raw) : { agencyName: "", contactEmail: "" };
  } catch {
    return { agencyName: "", contactEmail: "" };
  }
}

export default function ProposalPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [opp, setOpp] = useState<Opportunity | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sender, setSender] = useState<SenderInfo>({ agencyName: "", contactEmail: "" });
  const [editingSender, setEditingSender] = useState(false);

  const [paymentsEnabled, setPaymentsEnabled] = useState(false);
  const [paymentRequest, setPaymentRequest] = useState<PaymentRequest | null>(null);
  const [amountDraft, setAmountDraft] = useState("");
  const [requestingPayment, setRequestingPayment] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);

  useEffect(() => {
    setSender(loadSender());
    api.opportunities.get(id).then(setOpp).catch((e) => setError(e.message));
    api.payments
      .getConfig()
      .then((c) => setPaymentsEnabled(c.enabled))
      .catch(() => setPaymentsEnabled(false));
    api.payments
      .get(id)
      .then(setPaymentRequest)
      .catch(() => setPaymentRequest(null));
  }, [id]);

  async function requestPayment() {
    const dollars = Number(amountDraft);
    if (!Number.isFinite(dollars) || dollars <= 0) {
      setPaymentError("Enter a valid build fee amount");
      return;
    }
    setRequestingPayment(true);
    setPaymentError(null);
    try {
      const created = await api.payments.create(id, { amountCents: Math.round(dollars * 100) });
      setPaymentRequest(created);
    } catch (e) {
      setPaymentError((e as Error).message);
    } finally {
      setRequestingPayment(false);
    }
  }

  function saveSender(next: SenderInfo) {
    setSender(next);
    window.localStorage.setItem(BRAND_STORAGE_KEY, JSON.stringify(next));
  }

  if (error) return <p className="p-8 text-sm text-red-600">{error}</p>;
  if (!opp)
    return (
      <div className="p-8 max-w-3xl mx-auto space-y-3">
        <Skeleton className="h-6 w-1/2" />
        <Skeleton className="h-64" />
      </div>
    );

  const pkg = opp.servicePackage;
  if (!pkg) {
    return (
      <div className="p-8 max-w-2xl">
        <button onClick={() => router.back()} className="flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-800 mb-6">
          <ArrowLeft size={14} /> Back
        </button>
        <p className="text-sm text-gray-600">
          This opportunity doesn't have a service package yet, so there's nothing to package into a proposal.
        </p>
      </div>
    );
  }

  const today = new Date().toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
  const clientName = opp.company?.name ?? "Prospective Client";

  return (
    <div className="p-8 max-w-3xl mx-auto animate-fade-in">
      <div className="no-print flex items-center justify-between mb-6">
        <button
          onClick={() => router.back()}
          className={`flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-800 transition-colors duration-150 cursor-pointer rounded ${FOCUS_RING}`}
        >
          <ArrowLeft size={14} /> Back
        </button>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setEditingSender((v) => !v)}
            className={`text-xs text-gray-500 hover:text-gray-800 underline transition-colors duration-150 cursor-pointer rounded ${FOCUS_RING}`}
          >
            {editingSender ? "Done" : "Edit sender info"}
          </button>
          <button
            onClick={() => window.print()}
            className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm border border-brand-600/40 bg-brand-600/15 text-brand-700 hover:bg-brand-600/25 transition-colors duration-150 cursor-pointer ${FOCUS_RING}`}
          >
            <Printer size={14} /> Export / Print
          </button>
        </div>
      </div>

      {editingSender && (
        <div className="no-print mb-6 bg-white border border-gray-200 rounded-2xl p-4 space-y-3">
          <div>
            <label className="block text-xs uppercase tracking-wide text-gray-500 mb-1">Your agency name</label>
            <input
              value={sender.agencyName}
              onChange={(e) => saveSender({ ...sender, agencyName: e.target.value })}
              placeholder="e.g. Patriot AI Consulting"
              className={`w-full bg-gray-50 border border-gray-200 rounded-md px-3 py-1.5 text-sm text-gray-900 ${FOCUS_RING}`}
            />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-wide text-gray-500 mb-1">Your contact email</label>
            <input
              value={sender.contactEmail}
              onChange={(e) => saveSender({ ...sender, contactEmail: e.target.value })}
              placeholder="e.g. you@youragency.com"
              className={`w-full bg-gray-50 border border-gray-200 rounded-md px-3 py-1.5 text-sm text-gray-900 ${FOCUS_RING}`}
            />
          </div>
          <p className="text-xs text-gray-500">Saved locally in this browser and reused on future proposals.</p>
        </div>
      )}

      <div className="print-page bg-white border border-gray-200 rounded-2xl p-10">
        <div className="flex items-start justify-between border-b border-gray-200 pb-6 mb-8">
          <div>
            <p className="text-xs uppercase tracking-wide text-gray-500">Proposal</p>
            <h1 className="text-2xl font-semibold text-gray-900 mt-1">{pkg.name}</h1>
            <p className="text-sm text-gray-600 mt-1">Prepared for {clientName}</p>
          </div>
          <div className="text-right text-xs text-gray-500">
            {sender.agencyName && <p className="text-gray-700 font-medium">{sender.agencyName}</p>}
            {sender.contactEmail && <p>{sender.contactEmail}</p>}
            <p>{today}</p>
          </div>
        </div>

        <ProposalSection title="The opportunity">{pkg.description}</ProposalSection>
        <ProposalSection title="Business impact">{opp.businessImpact}</ProposalSection>
        <ProposalSection title="Why this, why now">{pkg.pitch}</ProposalSection>
        <ProposalSection title="Proposed solution">{opp.recommendedSolution}</ProposalSection>

        <div className="mb-8">
          <h2 className="text-xs uppercase tracking-wide text-gray-500 mb-2">Deliverables</h2>
          <ul className="list-disc list-inside text-sm text-gray-700 leading-relaxed space-y-1">
            {pkg.deliverables.map((d, i) => (
              <li key={i}>{d}</li>
            ))}
          </ul>
        </div>

        <div className="mb-8 bg-gray-50 border border-gray-200 rounded-lg p-5">
          <h2 className="text-xs uppercase tracking-wide text-gray-500 mb-2">Investment</h2>
          <p className="text-sm text-gray-800 leading-relaxed">{pkg.pricing}</p>
        </div>

        <div className="border-t border-gray-200 pt-6 text-sm text-gray-600">
          <p>
            Ready to move forward? Reply to this proposal or reach out directly
            {sender.contactEmail ? ` at ${sender.contactEmail}` : ""} and we'll schedule a kickoff call.
          </p>
        </div>
      </div>

      {paymentsEnabled && (
        <div className="no-print mt-6 bg-white border border-gray-200 rounded-2xl p-5">
          <h2 className="text-sm font-medium text-gray-800 mb-1">Request payment</h2>
          <p className="text-xs text-gray-500 mb-4">Create a Stripe payment link for this package's build fee.</p>

          {paymentRequest ? (
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm text-gray-800">
                  ${(paymentRequest.amountCents / 100).toFixed(2)} {paymentRequest.currency.toUpperCase()}
                </p>
                <a
                  href={paymentRequest.stripePaymentLinkUrl}
                  target="_blank"
                  rel="noreferrer"
                  className={`text-xs text-brand-700 underline break-all rounded ${FOCUS_RING}`}
                >
                  {paymentRequest.stripePaymentLinkUrl}
                </a>
              </div>
              <span
                className={`shrink-0 text-xs px-2.5 py-1 rounded-full border ${
                  paymentRequest.status === "PAID"
                    ? "bg-green-50 border-green-200 text-green-700"
                    : "bg-amber-50 border-amber-200 text-amber-700"
                }`}
              >
                {paymentRequest.status === "PAID" ? "Paid" : "Awaiting payment"}
              </span>
            </div>
          ) : (
            <div className="flex items-end gap-2">
              <div>
                <label className="block text-xs uppercase tracking-wide text-gray-500 mb-1">Build fee (USD)</label>
                <input
                  type="number"
                  min={1}
                  step="0.01"
                  value={amountDraft}
                  disabled={requestingPayment}
                  onChange={(e) => setAmountDraft(e.target.value)}
                  placeholder="5000"
                  className={`w-32 bg-gray-50 border border-gray-200 rounded-md px-3 py-1.5 text-sm text-gray-900 ${FOCUS_RING}`}
                />
              </div>
              <button
                onClick={requestPayment}
                disabled={requestingPayment || !amountDraft}
                className={`rounded-full px-3 py-1.5 text-sm border border-brand-600/40 bg-brand-600/15 text-brand-700 hover:bg-brand-600/25 transition-colors duration-150 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`}
              >
                Request payment
              </button>
            </div>
          )}
          {paymentError && <p className="text-xs text-red-600 mt-2">{paymentError}</p>}
        </div>
      )}
    </div>
  );
}

function ProposalSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-6">
      <h2 className="text-xs uppercase tracking-wide text-gray-500 mb-1.5">{title}</h2>
      <p className="text-sm text-gray-700 leading-relaxed">{children}</p>
    </div>
  );
}
