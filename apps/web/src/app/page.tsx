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

export default function LandingPage() {
  const router = useRouter();
  // Lazy-init reads the cookie synchronously on the client only, so server-rendered HTML
  // (and logged-out visitors, the common case) always gets the real landing page — no blank
  // flash while an effect resolves. Already-logged-in visitors redirect on mount instead.
  const [isLoggedIn] = useState(() => typeof window !== "undefined" && !!getToken());

  useEffect(() => {
    if (isLoggedIn) router.replace("/dashboard");
  }, [isLoggedIn, router]);

  if (isLoggedIn) return null;

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="border-b border-gray-200 bg-white">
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

      <section className="max-w-4xl mx-auto px-6 pt-20 pb-16 text-center animate-fade-in">
        <h1 className="text-4xl sm:text-5xl font-semibold text-gray-900 tracking-tight leading-tight">
          Turn AI opportunities into revenue — on autopilot.
        </h1>
        <p className="mt-5 text-lg text-gray-600 max-w-2xl mx-auto">
          Topwhales OP researches, scores, and packages AI-implementation opportunities for your agency —
          from signal discovery all the way to a signed proposal.
        </p>
        <div className="mt-8 flex items-center justify-center gap-3">
          <Link
            href="/auth/register"
            className={`flex items-center gap-2 rounded-full px-6 py-3 text-sm font-medium bg-brand-600 text-white hover:bg-brand-700 transition-colors duration-150 ${FOCUS_RING}`}
          >
            Get started free <ArrowRight size={15} />
          </Link>
          <Link
            href="/auth/login"
            className={`rounded-full px-6 py-3 text-sm font-medium border border-gray-200 text-gray-700 hover:bg-gray-100 transition-colors duration-150 ${FOCUS_RING}`}
          >
            Log in
          </Link>
        </div>
      </section>

      <section className="max-w-6xl mx-auto px-6 pb-20">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, description }) => (
            <div key={title} className="bg-white border border-gray-200 rounded-2xl shadow-sm p-6">
              <div className="w-9 h-9 rounded-lg bg-brand-50 flex items-center justify-center mb-4">
                <Icon size={18} className="text-brand-700" />
              </div>
              <h3 className="text-sm font-semibold text-gray-900">{title}</h3>
              <p className="text-sm text-gray-600 mt-1.5 leading-relaxed">{description}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-white border-y border-gray-200">
        <div className="max-w-5xl mx-auto px-6 py-20">
          <h2 className="text-2xl font-semibold text-gray-900 tracking-tight text-center">How it works</h2>
          <div className="grid gap-8 sm:grid-cols-3 mt-12">
            {STEPS.map(({ icon: Icon, title, description }, i) => (
              <div key={title} className="text-center">
                <div className="w-10 h-10 rounded-full bg-brand-600 text-white flex items-center justify-center mx-auto mb-4 text-sm font-semibold">
                  {i + 1}
                </div>
                <Icon size={20} className="text-brand-700 mx-auto mb-3" />
                <h3 className="text-sm font-semibold text-gray-900">{title}</h3>
                <p className="text-sm text-gray-600 mt-1.5 leading-relaxed">{description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="max-w-3xl mx-auto px-6 py-20 text-center">
        <h2 className="text-2xl font-semibold text-gray-900 tracking-tight">Ready to fill your pipeline?</h2>
        <p className="text-sm text-gray-600 mt-2">Free to get started — no credit card required.</p>
        <Link
          href="/auth/register"
          className={`inline-flex items-center gap-2 mt-6 rounded-full px-6 py-3 text-sm font-medium bg-brand-600 text-white hover:bg-brand-700 transition-colors duration-150 ${FOCUS_RING}`}
        >
          Get started free <ArrowRight size={15} />
        </Link>
      </section>

      <footer className="border-t border-gray-200">
        <div className="max-w-6xl mx-auto px-6 py-8 text-center text-xs text-gray-400">
          © {new Date().getFullYear()} Topwhales OP
        </div>
      </footer>
    </div>
  );
}
