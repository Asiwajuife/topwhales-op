"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { api } from "@/lib/api";

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password !== confirmPassword) {
      setError("Passwords don't match");
      return;
    }
    if (!token) {
      setError("Missing or invalid reset link");
      return;
    }
    setLoading(true);
    try {
      await api.auth.resetPassword(token, password);
      setDone(true);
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
        <p className="text-sm text-gray-600">This password reset link is missing or malformed.</p>
        <Link href="/auth/forgot-password" className="text-sm text-brand-600 hover:text-brand-800">
          Request a new link
        </Link>
      </div>
    );
  }

  if (done) {
    return (
      <div className="w-full max-w-sm space-y-4 bg-white border border-gray-200 rounded-2xl shadow-sm p-8 animate-fade-in">
        <h1 className="text-xl font-semibold text-gray-900">Password updated</h1>
        <p className="text-sm text-gray-600">You can now sign in with your new password.</p>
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
      <h1 className="text-xl font-semibold text-gray-900">Set a new password</h1>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <input
        type="password"
        placeholder="New password"
        required
        minLength={8}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        className="w-full rounded-md bg-gray-100 border border-gray-300 px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-brand-500"
      />
      <input
        type="password"
        placeholder="Confirm new password"
        required
        minLength={8}
        value={confirmPassword}
        onChange={(e) => setConfirmPassword(e.target.value)}
        className="w-full rounded-md bg-gray-100 border border-gray-300 px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-brand-500"
      />
      <button
        type="submit"
        disabled={loading}
        className="w-full rounded-full bg-brand-600 hover:bg-brand-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-medium py-2 transition-colors duration-150 cursor-pointer"
      >
        {loading ? "Updating..." : "Update password"}
      </button>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <Suspense fallback={null}>
        <ResetPasswordForm />
      </Suspense>
    </div>
  );
}
