"use client";

import { useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await api.auth.requestPasswordReset(email);
      setSent(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <div className="w-full max-w-sm space-y-4 bg-white border border-gray-200 rounded-2xl shadow-sm p-8 animate-fade-in">
        <h1 className="text-xl font-semibold text-gray-900">Reset your password</h1>

        {sent ? (
          <>
            <p className="text-sm text-gray-600">
              If that email is registered, we&apos;ve sent a link to reset your password. It expires in 1 hour.
            </p>
            <Link href="/auth/login" className="text-sm text-brand-600 hover:text-brand-800">
              Back to sign in
            </Link>
          </>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <p className="text-sm text-gray-600">Enter your email and we&apos;ll send you a reset link.</p>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <input
              type="email"
              placeholder="Email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-md bg-gray-100 border border-gray-300 px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-full bg-brand-600 hover:bg-brand-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-medium py-2 transition-colors duration-150 cursor-pointer"
            >
              {loading ? "Sending..." : "Send reset link"}
            </button>
            <p className="text-sm text-gray-600">
              <Link href="/auth/login" className="text-brand-600 hover:text-brand-800">
                Back to sign in
              </Link>
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
