"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Radar,
  Building2,
  Bookmark,
  Settings,
  LogOut,
  Users,
  BarChart3,
  BookOpen,
  Sparkles,
  MessageCircle,
} from "lucide-react";
import { clearToken } from "@/lib/api";
import { FOCUS_RING } from "@/components/ui";

const menuLinks = [
  { href: "/dashboard", label: "Executive Dashboard", icon: LayoutDashboard },
  { href: "/dashboard/opportunities", label: "Live Opportunity Feed", icon: Radar },
  { href: "/dashboard/companies", label: "Company Analysis", icon: Building2 },
  { href: "/dashboard/saved", label: "Interested / Watchlist", icon: Bookmark },
  { href: "/dashboard/analytics", label: "Analytics & Forecast", icon: BarChart3 },
  { href: "/dashboard/reports", label: "Weekly Reports", icon: BookOpen },
  { href: "/dashboard/community", label: "Community", icon: MessageCircle },
];

const comingSoonLinks = [{ label: "Client CRM", icon: Users }];

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();

  return (
    <aside className="w-64 shrink-0 border-r border-gray-200 bg-white h-screen flex flex-col">
      <div className="flex items-center gap-2 px-5 py-5 border-b border-gray-200">
        <div className="w-7 h-7 rounded-lg bg-brand-600 flex items-center justify-center">
          <Sparkles size={15} className="text-white" />
        </div>
        <span className="text-sm font-semibold text-gray-900">Topwhales OP</span>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        <div className="px-3 pb-1 text-[11px] font-medium uppercase tracking-wide text-gray-400">Menu</div>
        {menuLinks.map(({ href, label, icon: Icon }) => {
          const active = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              className={`relative flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors duration-150 ${FOCUS_RING} ${
                active ? "bg-brand-50 text-brand-700 font-semibold" : "text-gray-600 font-medium hover:bg-gray-50 hover:text-gray-900"
              }`}
            >
              {active && <span className="absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-full bg-brand-600" />}
              <Icon size={16} />
              {label}
            </Link>
          );
        })}

        <div className="pt-5 pb-1 px-3 text-[11px] font-medium uppercase tracking-wide text-gray-400">Coming soon</div>
        {comingSoonLinks.map(({ label, icon: Icon }) => (
          <div
            key={label}
            className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-gray-400 cursor-not-allowed"
            title="Not yet built"
          >
            <Icon size={16} />
            {label}
          </div>
        ))}
      </nav>

      <div className="px-3 py-4 border-t border-gray-200 space-y-1">
        <div className="px-3 pb-1 text-[11px] font-medium uppercase tracking-wide text-gray-400">General</div>
        <Link
          href="/dashboard/settings"
          className={`relative flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors duration-150 ${FOCUS_RING} ${
            pathname === "/dashboard/settings"
              ? "bg-brand-50 text-brand-700 font-semibold"
              : "text-gray-600 font-medium hover:bg-gray-50 hover:text-gray-900"
          }`}
        >
          {pathname === "/dashboard/settings" && (
            <span className="absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-full bg-brand-600" />
          )}
          <Settings size={16} />
          Settings
        </Link>
        <button
          onClick={() => {
            clearToken();
            router.push("/auth/login");
          }}
          className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 hover:text-gray-900 transition-colors duration-150 cursor-pointer ${FOCUS_RING}`}
        >
          <LogOut size={16} />
          Sign out
        </button>
      </div>
    </aside>
  );
}
