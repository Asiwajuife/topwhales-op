import Link, { LinkProps } from "next/link";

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
