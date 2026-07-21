"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { Opportunity } from "@/lib/api";
import { downloadOpportunities } from "@/lib/export-opportunities";
import { FOCUS_RING } from "@/components/ui";

export function ExportButton({
  opportunities,
  filenamePrefix,
}: {
  opportunities: Opportunity[];
  filenamePrefix?: string;
}) {
  const [format, setFormat] = useState<"csv" | "json">("csv");

  return (
    <div className="flex items-center gap-1.5">
      <select
        value={format}
        onChange={(e) => setFormat(e.target.value as "csv" | "json")}
        aria-label="Export format"
        className={`text-xs border border-gray-200 rounded-full px-2.5 py-1.5 text-gray-600 bg-white cursor-pointer ${FOCUS_RING}`}
      >
        <option value="csv">CSV</option>
        <option value="json">JSON</option>
      </select>
      <button
        onClick={() => downloadOpportunities(opportunities, format, filenamePrefix)}
        disabled={opportunities.length === 0}
        className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium border border-gray-200 text-gray-600 hover:bg-gray-100 hover:text-gray-900 disabled:opacity-50 disabled:cursor-not-allowed transition-colors duration-150 cursor-pointer ${FOCUS_RING}`}
      >
        <Download size={13} /> Export
      </button>
    </div>
  );
}
