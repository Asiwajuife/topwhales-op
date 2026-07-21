import { renderWeeklyReportEmailHtml, weeklyReportEmailSubject } from "./weekly-report-email";
import { WeeklyReportData } from "./weekly-report.service";

function makeReport(overrides: Partial<WeeklyReportData> = {}): WeeklyReportData {
  return {
    since: new Date("2026-07-14T00:00:00Z"),
    newOpportunitiesCount: 3,
    topOpportunities: [
      { id: "opp-1", problemSummary: "Manual invoice reconciliation", score: { totalScore: 82 } },
      { id: "opp-2", problemSummary: "No CRM integration", score: null },
    ],
    runs: [
      {
        id: "run-1",
        trigger: "SCHEDULED",
        status: "COMPLETED",
        targetCompany: null,
        startedAt: new Date("2026-07-15T06:00:00Z"),
        _count: { signals: 12 },
      },
      {
        id: "run-2",
        trigger: "COMPANY_ANALYSIS",
        status: "FAILED",
        targetCompany: "Acme Inc",
        startedAt: new Date("2026-07-16T06:00:00Z"),
        _count: { signals: 0 },
      },
    ],
    ...overrides,
  };
}

describe("weeklyReportEmailSubject", () => {
  it("pluralizes 'opportunities' when the count isn't 1", () => {
    expect(weeklyReportEmailSubject(makeReport({ newOpportunitiesCount: 3 }))).toContain("3 new opportunities");
    expect(weeklyReportEmailSubject(makeReport({ newOpportunitiesCount: 0 }))).toContain("0 new opportunities");
  });

  it("uses singular 'opportunity' for exactly 1", () => {
    expect(weeklyReportEmailSubject(makeReport({ newOpportunitiesCount: 1 }))).toContain("1 new opportunity");
    expect(weeklyReportEmailSubject(makeReport({ newOpportunitiesCount: 1 }))).not.toContain("opportunities");
  });
});

describe("renderWeeklyReportEmailHtml", () => {
  it("includes each top opportunity's summary and score", () => {
    const html = renderWeeklyReportEmailHtml(makeReport());
    expect(html).toContain("Manual invoice reconciliation");
    expect(html).toContain("82/100");
    expect(html).toContain("No CRM integration");
    expect(html).toContain("0/100"); // null score falls back to 0, not "null" or a crash
  });

  it("includes each run's trigger, target company, status, and signal count", () => {
    const html = renderWeeklyReportEmailHtml(makeReport());
    expect(html).toContain("SCHEDULED");
    expect(html).toContain("12 signals");
    expect(html).toContain("COMPANY_ANALYSIS");
    expect(html).toContain("Acme Inc");
    expect(html).toContain("FAILED");
  });

  it("shows a friendly empty state instead of an empty list when there's nothing to report", () => {
    const html = renderWeeklyReportEmailHtml(makeReport({ topOpportunities: [], runs: [] }));
    expect(html).toContain("No new opportunities this week.");
    expect(html).toContain("No research runs this week.");
  });

  it("escapes HTML in user-controlled fields to prevent injection into the email", () => {
    const html = renderWeeklyReportEmailHtml(
      makeReport({
        topOpportunities: [{ id: "opp-1", problemSummary: "<script>alert(1)</script>", score: null }],
      }),
    );
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("&lt;script&gt;");
  });
});
