import { Card } from "@/components/ui";

export function StatCard({
  icon: Icon,
  label,
  value,
  hero,
}: {
  icon: any;
  label: string;
  value: string | number;
  hero?: boolean;
}) {
  if (hero) {
    return (
      <div className="rounded-2xl shadow-sm p-5 bg-brand-600 text-white">
        <div className="w-9 h-9 rounded-lg bg-white/15 flex items-center justify-center mb-3">
          <Icon size={17} className="text-white" />
        </div>
        <div className="text-2xl font-semibold tabular-nums">{value}</div>
        <div className="text-xs text-white/80 mt-1">{label}</div>
      </div>
    );
  }
  return (
    <Card className="p-5">
      <div className="w-9 h-9 rounded-lg bg-brand-600/15 flex items-center justify-center mb-3">
        <Icon size={17} className="text-brand-600" />
      </div>
      <div className="text-2xl font-semibold text-gray-900 tabular-nums">{value}</div>
      <div className="text-xs text-gray-500 mt-1">{label}</div>
    </Card>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const colors: Record<string, string> = {
    PENDING: "bg-gray-200 text-gray-800",
    RUNNING: "bg-amber-50 text-amber-700",
    COMPLETED: "bg-emerald-50 text-emerald-700",
    FAILED: "bg-red-50 text-red-600",
  };
  return <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${colors[status] ?? ""}`}>{status}</span>;
}
