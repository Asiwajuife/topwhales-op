export function ScorePill({ score }: { score: number }) {
  const color =
    score >= 70
      ? "text-emerald-700 bg-emerald-50 border-emerald-200"
      : score >= 40
        ? "text-amber-700 bg-amber-50 border-amber-200"
        : "text-gray-600 bg-gray-100 border-gray-200";
  return <div className={`shrink-0 rounded-full border px-2.5 py-1 text-sm font-semibold tabular-nums ${color}`}>{score}</div>;
}
