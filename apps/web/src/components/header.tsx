"use client";

import { useEffect, useState } from "react";
import { Bell, Mail, Search } from "lucide-react";
import { getToken } from "@/lib/api";

function decodeEmailFromToken(): string | null {
  const token = getToken();
  if (!token) return null;
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return payload.email ?? null;
  } catch {
    return null;
  }
}

export function Header() {
  const [email, setEmail] = useState<string | null>(null);

  useEffect(() => {
    setEmail(decodeEmailFromToken());
  }, []);

  const initial = email ? email[0].toUpperCase() : "?";

  return (
    <header className="flex items-center gap-4 px-8 py-4 border-b border-gray-200 bg-white">
      <div className="relative flex-1 max-w-md">
        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
        <input
          type="text"
          placeholder="Search..."
          className="w-full rounded-full bg-gray-50 border border-gray-200 pl-9 pr-12 py-2 text-sm text-gray-700 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-brand-500"
        />
        <kbd className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-gray-400 bg-white border border-gray-200 rounded-md px-1.5 py-0.5">
          ⌘F
        </kbd>
      </div>

      <div className="flex items-center gap-2 ml-auto">
        <button
          aria-label="Messages"
          className="w-9 h-9 rounded-full border border-gray-200 flex items-center justify-center text-gray-500 hover:bg-gray-50 hover:text-gray-700 transition-colors duration-150 cursor-pointer"
        >
          <Mail size={16} />
        </button>
        <button
          aria-label="Notifications"
          className="w-9 h-9 rounded-full border border-gray-200 flex items-center justify-center text-gray-500 hover:bg-gray-50 hover:text-gray-700 transition-colors duration-150 cursor-pointer"
        >
          <Bell size={16} />
        </button>
        {email && (
          <div className="flex items-center gap-2 pl-2">
            <div className="w-8 h-8 rounded-full bg-brand-600 text-white text-sm font-semibold flex items-center justify-center shrink-0">
              {initial}
            </div>
            <span className="text-sm text-gray-700 hidden sm:inline">{email}</span>
          </div>
        )}
      </div>
    </header>
  );
}
