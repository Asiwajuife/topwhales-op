"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Sparkles,
  Radar,
  Building2,
  BookOpen,
  BarChart3,
  MessageCircle,
  ArrowRight,
  Search,
  Wand2,
  Handshake,
  Bookmark,
  CheckCircle2,
} from "lucide-react";
import { getToken } from "@/lib/api";
import { FOCUS_RING } from "@/components/ui";

const FEATURES = [
  {
    icon: Radar,
    title: "Live Opportunity Feed",
    description: "Autonomous research agents watch the web around the clock and surface AI-implementation opportunities, scored and ranked automatically.",
  },
  {
    icon: Building2,
    title: "Company Analysis",
    description: "One-click AI-maturity analysis for any company, optionally enriched with real firmographic data from Crunchbase.",
  },
  {
    icon: BookOpen,
    title: "Service Packages & Proposals",
    description: "Every opportunity comes with a generated service package, pitch, and cold email — plus payment links and booking pages, ready to send.",
  },
  {
    icon: BarChart3,
    title: "Analytics & Forecast",
    description: "Track your pipeline funnel, win rates, and forecasted revenue in one view, with weekly reports delivered to your inbox.",
  },
  {
    icon: MessageCircle,
    title: "Community",
    description: "Swap notes with other agencies building on Topwhales OP — a shared space, separate from your private pipeline data.",
  },
];

const STEPS = [
  {
    icon: Search,
    title: "We watch the web",
    description: "RSS feeds, GitHub activity, and public signals are monitored continuously for AI-implementation opportunities.",
  },
  {
    icon: Wand2,
    title: "AI scores & packages every lead",
    description: "Each signal is scored on demand, urgency, and ease of implementation, then turned into a ready-to-send service package.",
  },
  {
    icon: Handshake,
    title: "You close the deal",
    description: "Send the proposal, request payment, and book the kickoff call — all from one place.",
  },
];

const TRUST_BULLETS = ["Free to get started", "No credit card required", "Set up in minutes"];

export default function LandingPage() {
  const router = useRouter();
  // Starts false on both server and client so the first render always matches (no hydration
  // mismatch) — the token check only ever runs client-side, after mount, inside the effect.
  const [redirecting, setRedirecting] = useState(false);

  useEffect(() => {
    if (getToken()) {
      setRedirecting(true);
      router.replace("/dashboard");
    }
  }, [router]);

  if (redirecting) return null;

  return (
    <div className="min-h-screen bg-white">
      <header className="border-b border-gray-200 bg-white/80 backdrop-blur sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-brand-600 flex items-center justify-center">
              <Sparkles size={15} className="text-white" />
            </div>
            <span className="text-sm font-semibold text-gray-900">Topwhales OP</span>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/auth/login"
              className={`rounded-full px-4 py-2 text-sm font-medium text-gray-600 hover:text-gray-900 transition-colors duration-150 ${FOCUS_RING}`}
            >
              Log in
            </Link>
            <Link
              href="/auth/register"
              className={`rounded-full px-4 py-2 text-sm font-medium bg-brand-600 text-white hover:bg-brand-700 transition-colors duration-150 ${FOCUS_RING}`}
            >
              Get started free
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute -top-40 -right-32 w-[32rem] h-[32rem] rounded-full bg-brand-100/60 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 -left-32 w-96 h-96 rounded-full bg-brand-50 blur-3xl" />

        <div className="relative max-w-6xl mx-auto px-6 pt-20 pb-24 grid lg:grid-cols-2 gap-16 items-center">
          <div className="animate-fade-in">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 border border-brand-100 px-3 py-1 text-xs font-medium text-brand-700">
              <Sparkles size={12} /> AI Opportunity OS for agencies
            </span>
            <h1 className="mt-5 text-4xl sm:text-5xl font-semibold text-gray-900 tracking-tight leading-[1.1]">
              Turn AI opportunities into revenue — on autopilot.
            </h1>
            <p className="mt-5 text-lg text-gray-600 max-w-lg leading-relaxed">
              Topwhales OP researches, scores, and packages AI-implementation opportunities for your agency —
              from signal discovery all the way to a signed proposal.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                href="/auth/register"
                className={`flex items-center gap-2 rounded-full px-6 py-3 text-sm font-medium bg-brand-600 text-white shadow-sm hover:bg-brand-700 hover:shadow-md transition-all duration-150 ${FOCUS_RING}`}
              >
                Get started free <ArrowRight size={15} />
              </Link>
              <Link
                href="/auth/login"
                className={`rounded-full px-6 py-3 text-sm font-medium border border-gray-200 text-gray-700 hover:bg-gray-50 transition-colors duration-150 ${FOCUS_RING}`}
              >
                Log in
              </Link>
            </div>
            <div className="mt-8 flex flex-wrap gap-x-6 gap-y-2">
              {TRUST_BULLETS.map((bullet) => (
                <span key={bullet} className="flex items-center gap-1.5 text-xs text-gray-500">
                  <CheckCircle2 size={13} className="text-brand-600" /> {bullet}
                </span>
              ))}
            </div>
          </div>

          <div className="relative animate-fade-in">
            <div className="absolute inset-0 translate-x-4 translate-y-4 rounded-2xl bg-brand-600/10" />
            <div className="relative bg-white border border-gray-200 rounded-2xl shadow-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-gray-400 uppercase tracking-wide">Live Opportunity Feed</span>
                <span className="flex items-center gap-1 text-[11px] text-brand-700 bg-brand-50 rounded-full px-2 py-0.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-brand-600 animate-pulse" /> scanning
                </span>
              </div>

              <PreviewOpportunityCard
                title="Manual invoice reconciliation across support tickets"
                meta="RSS signal · medium complexity · 2-3 weeks"
                score={87}
              />
              <PreviewOpportunityCard
                title="No AI-assisted triage for inbound leads"
                meta="GitHub signal · low complexity · 1 week"
                score={74}
              />

              <div className="rounded-xl border border-dashed border-gray-200 p-3 text-xs text-gray-500 flex items-center gap-2">
                <Wand2 size={13} className="text-brand-600 shrink-0" />
                Service package, pitch, and cold email generated automatically for every match above.
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="bg-gray-50 border-y border-gray-200">
        <div className="max-w-6xl mx-auto px-6 py-20">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="text-2xl sm:text-3xl font-semibold text-gray-900 tracking-tight">Everything the pipeline needs</h2>
            <p className="mt-3 text-gray-600">One system that watches, scores, packages, and tracks — so your team spends time closing, not searching.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, description }) => (
              <div
                key={title}
                className="bg-white border border-gray-200 rounded-2xl shadow-sm hover:shadow-md hover:border-gray-300 transition-all duration-200 p-6"
              >
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 flex items-center justify-center mb-4 shadow-sm">
                  <Icon size={18} className="text-white" />
                </div>
                <h3 className="text-sm font-semibold text-gray-900">{title}</h3>
                <p className="text-sm text-gray-600 mt-1.5 leading-relaxed">{description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="bg-white">
        <div className="max-w-5xl mx-auto px-6 py-20">
          <h2 className="text-2xl sm:text-3xl font-semibold text-gray-900 tracking-tight text-center">How it works</h2>
          <div className="relative grid gap-10 sm:grid-cols-3 mt-14">
            <div className="hidden sm:block absolute top-5 left-[16.5%] right-[16.5%] h-px bg-gray-200" />
            {STEPS.map(({ icon: Icon, title, description }, i) => (
              <div key={title} className="relative text-center">
                <div className="relative z-10 w-10 h-10 rounded-full bg-brand-600 text-white flex items-center justify-center mx-auto mb-5 text-sm font-semibold shadow-sm ring-4 ring-white">
                  {i + 1}
                </div>
                <div className="w-9 h-9 rounded-lg bg-brand-50 flex items-center justify-center mx-auto mb-3">
                  <Icon size={17} className="text-brand-700" />
                </div>
                <h3 className="text-sm font-semibold text-gray-900">{title}</h3>
                <p className="text-sm text-gray-600 mt-1.5 leading-relaxed max-w-xs mx-auto">{description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="max-w-6xl mx-auto px-6 py-16">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-700 to-brand-900 px-8 py-14 text-center">
          <div className="pointer-events-none absolute -top-24 -left-16 w-72 h-72 rounded-full bg-white/10 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -right-16 w-72 h-72 rounded-full bg-white/10 blur-3xl" />
          <div className="relative">
            <h2 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight">Ready to fill your pipeline?</h2>
            <p className="text-sm text-brand-100 mt-2">Free to get started — no credit card required.</p>
            <Link
              href="/auth/register"
              className={`inline-flex items-center gap-2 mt-6 rounded-full px-6 py-3 text-sm font-medium bg-white text-brand-800 hover:bg-brand-50 shadow-sm transition-colors duration-150 ${FOCUS_RING}`}
            >
              Get started free <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-gray-200">
        <div className="max-w-6xl mx-auto px-6 py-8 text-center text-xs text-gray-400">
          © {new Date().getFullYear()} Topwhales OP
        </div>
      </footer>
    </div>
  );
}

function PreviewOpportunityCard({ title, meta, score }: { title: string; meta: string; score: number }) {
  return (
    <div className="rounded-xl border border-gray-100 bg-gray-50/60 p-3">
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-medium text-gray-800 leading-snug">{title}</p>
        <span className="shrink-0 flex items-center justify-center w-8 h-8 rounded-full bg-brand-600 text-white text-[11px] font-semibold">
          {score}
        </span>
      </div>
      <div className="flex items-center justify-between mt-2">
        <p className="text-[11px] text-gray-400">{meta}</p>
        <span className="flex items-center gap-1 text-[11px] text-brand-700">
          <Bookmark size={11} /> Interested
        </span>
      </div>
    </div>
  );
}
