import { WeeklyReportData } from "./weekly-report.service";

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return count === 1 ? singular : plural;
}

export function weeklyReportEmailSubject(data: WeeklyReportData): string {
  return `Your weekly AI opportunity digest — ${data.newOpportunitiesCount} new ${pluralize(data.newOpportunitiesCount, "opportunity", "opportunities")}`;
}

export function renderWeeklyReportEmailHtml(data: WeeklyReportData): string {
  const topOpportunitiesHtml = data.topOpportunities.length
    ? data.topOpportunities
        .map((o) => `<li>${escapeHtml(o.problemSummary)} — score ${o.score?.totalScore ?? 0}/100</li>`)
        .join("")
    : "<li>No new opportunities this week.</li>";

  const runsHtml = data.runs.length
    ? data.runs
        .map((r) => {
          const target = r.targetCompany ? ` — ${escapeHtml(r.targetCompany)}` : "";
          return `<li>${escapeHtml(r.trigger)}${target} · ${escapeHtml(r.status)} · ${r._count.signals} signals · ${r.startedAt.toLocaleString()}</li>`;
        })
        .join("")
    : "<li>No research runs this week.</li>";

  return `
    <h1>Your weekly AI opportunity digest</h1>
    <p>Since ${data.since.toLocaleDateString()}:</p>
    <p>
      <strong>${data.newOpportunitiesCount}</strong> new ${pluralize(data.newOpportunitiesCount, "opportunity", "opportunities")} discovered
      across <strong>${data.runs.length}</strong> research ${pluralize(data.runs.length, "run")}.
    </p>
    <h2>Top opportunities</h2>
    <ul>${topOpportunitiesHtml}</ul>
    <h2>Research runs</h2>
    <ul>${runsHtml}</ul>
  `;
}
