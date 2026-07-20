"use client";

import Link, { LinkProps } from "next/link";
import { useCallback, useRef, useState } from "react";

const UNDO_WINDOW_MS = 6000;

const CARD_BASE = "bg-white border border-gray-200 rounded-2xl shadow-sm transition-colors duration-200";
const CARD_INTERACTIVE =
  "hover:border-gray-300 hover:shadow-md cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white";

export function Card({
  className = "",
  children,
  ...rest
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={`${CARD_BASE} ${className}`} {...rest}>
      {children}
    </div>
  );
}

export function CardLink({
  className = "",
  children,
  ...rest
}: LinkProps & { className?: string; children: React.ReactNode }) {
  return (
    <Link className={`${CARD_BASE} ${CARD_INTERACTIVE} ${className}`} {...rest}>
      {children}
    </Link>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-md bg-gray-100/60 ${className}`} />;
}

export const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white";

interface UndoToastState {
  message: string;
  onUndo: () => void;
}

/** Shows a dismissible "Undo" toast for `UNDO_WINDOW_MS` after a reversible action (e.g. a soft-delete). */
export function useUndoToast() {
  const [toast, setToast] = useState<UndoToastState | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dismiss = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setToast(null);
  }, []);

  const show = useCallback((message: string, onUndo: () => void) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setToast({ message, onUndo });
    timerRef.current = setTimeout(() => setToast(null), UNDO_WINDOW_MS);
  }, []);

  return { toast, show, dismiss };
}

export function UndoToast({
  toast,
  onDismiss,
}: {
  toast: UndoToastState | null;
  onDismiss: () => void;
}) {
  if (!toast) return null;
  return (
    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-4 rounded-full bg-gray-900 text-white text-sm pl-4 pr-2 py-2 shadow-lg animate-fade-in">
      <span>{toast.message}</span>
      <button
        onClick={() => {
          toast.onUndo();
          onDismiss();
        }}
        className={`font-medium text-brand-300 hover:text-brand-200 rounded-full px-3 py-1 cursor-pointer transition-colors duration-150 ${FOCUS_RING}`}
      >
        Undo
      </button>
    </div>
  );
}
