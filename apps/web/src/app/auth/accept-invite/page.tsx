"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { api, setToken } from "@/lib/api";

function AcceptInviteForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!token) {
      setError("Missing or invalid invite link");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const { accessToken } = await api.auth.acceptInvite({ token, name, password });
      setToken(accessToken);
      router.push("/dashboard");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  if (!token) {
    return (
      <div className="w-full max-w-sm space-y-4 bg-white border border-gray-200 rounded-2xl shadow-sm p-8 animate-fade-in">
        <h1 className="text-xl font-semibold text-gray-900">Invalid link</h1>
        <p className="text-sm text-gray-600">This invite link is missing or malformed.</p>
        <Link href="/auth/login" className="text-sm text-brand-600 hover:text-brand-800">
          Go to sign in
        </Link>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="w-full max-w-sm space-y-4 bg-white border border-gray-200 rounded-2xl shadow-sm p-8 animate-fade-in"
    >
      <h1 className="text-xl font-semibold text-gray-900">Join your team</h1>
      <p className="text-sm text-gray-600">Set your name and password to accept the invite.</p>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <input
        type="text"
        placeholder="Name"
        required
        value={name}
        onChange={(e) => setName(e.target.value)}
        className="w-full rounded-md bg-gray-100 border border-gray-300 px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-brand-500"
      />
      <input
        type="password"
        placeholder="Password (min 8 characters)"
        required
        minLength={8}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        className="w-full rounded-md bg-gray-100 border border-gray-300 px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-brand-500"
      />
      <button
        type="submit"
        disabled={loading}
        className="w-full rounded-full bg-brand-600 hover:bg-brand-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-medium py-2 transition-colors duration-150 cursor-pointer"
      >
        {loading ? "Joining..." : "Accept invite"}
      </button>
    </form>
  );
}

export default function AcceptInvitePage() {
  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <Suspense fallback={null}>
        <AcceptInviteForm />
      </Suspense>
    </div>
  );
}
