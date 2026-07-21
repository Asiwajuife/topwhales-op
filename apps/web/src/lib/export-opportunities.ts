import { Opportunity } from "./api";

const CSV_COLUMNS: { header: string; value: (o: Opportunity) => string }[] = [
  { header: "ID", value: (o) => o.id },
  { header: "Problem Summary", value: (o) => o.problemSummary },
  { header: "Business Impact", value: (o) => o.businessImpact },
  { header: "Root Cause", value: (o) => o.rootCause },
  { header: "Current Process", value: (o) => o.currentProcess },
  { header: "Recommended Solution", value: (o) => o.recommendedSolution },
  { header: "Recommended LLM", value: (o) => o.recommendedLLM },
  { header: "Recommended Tools", value: (o) => o.recommendedTools.join("; ") },
  { header: "Complexity", value: (o) => o.complexity },
  { header: "Est. Dev Time", value: (o) => o.estDevTime },
  { header: "Status", value: (o) => o.status },
  { header: "Score", value: (o) => String(o.score?.totalScore ?? "") },
  { header: "Company", value: (o) => o.company?.name ?? "" },
  { header: "Signal Source", value: (o) => o.signal?.source ?? "" },
  { header: "Signal URL", value: (o) => o.signal?.url ?? "" },
  { header: "Service Package", value: (o) => o.servicePackage?.name ?? "" },
  { header: "Pricing", value: (o) => o.servicePackage?.pricing ?? "" },
  { header: "Created At", value: (o) => o.createdAt },
];

function escapeCsvField(value: string): string {
  if (/[",\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function opportunitiesToCsv(opportunities: Opportunity[]): string {
  const header = CSV_COLUMNS.map((c) => escapeCsvField(c.header)).join(",");
  const rows = opportunities.map((o) => CSV_COLUMNS.map((c) => escapeCsvField(c.value(o))).join(","));
  return [header, ...rows].join("\r\n");
}

export function opportunitiesToJson(opportunities: Opportunity[]): string {
  return JSON.stringify(opportunities, null, 2);
}

function downloadBlob(content: string, mimeType: string, filename: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadOpportunities(opportunities: Opportunity[], format: "csv" | "json", filenamePrefix = "opportunities") {
  const timestamp = new Date().toISOString().slice(0, 10);
  if (format === "csv") {
    downloadBlob(opportunitiesToCsv(opportunities), "text/csv;charset=utf-8;", `${filenamePrefix}-${timestamp}.csv`);
  } else {
    downloadBlob(opportunitiesToJson(opportunities), "application/json;charset=utf-8;", `${filenamePrefix}-${timestamp}.json`);
  }
}
