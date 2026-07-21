import { WeeklyReportDeliveryService } from "./weekly-report-delivery.service";
import { WeeklyReportService, WeeklyReportData } from "./weekly-report.service";
import { MailClient } from "../mail/mail.client";
import { PrismaService } from "../prisma/prisma.service";

function makeReport(): WeeklyReportData {
  return {
    since: new Date("2026-07-14T00:00:00Z"),
    newOpportunitiesCount: 2,
    topOpportunities: [{ id: "opp-1", problemSummary: "Manual invoice reconciliation", score: { totalScore: 82 } }],
    runs: [],
  };
}

describe("WeeklyReportDeliveryService", () => {
  let prisma: { reportDeliveryConfig: { findUnique: jest.Mock; update: jest.Mock } };
  let weeklyReportService: jest.Mocked<Pick<WeeklyReportService, "build">>;
  let mail: jest.Mocked<Pick<MailClient, "send">>;
  let service: WeeklyReportDeliveryService;

  beforeEach(() => {
    prisma = {
      reportDeliveryConfig: {
        findUnique: jest.fn(),
        update: jest.fn().mockResolvedValue({}),
      },
    };
    weeklyReportService = { build: jest.fn().mockResolvedValue(makeReport()) };
    mail = { send: jest.fn().mockResolvedValue(undefined) };

    service = new WeeklyReportDeliveryService(
      prisma as unknown as PrismaService,
      weeklyReportService as unknown as WeeklyReportService,
      mail as unknown as MailClient,
    );
  });

  it("does nothing when the workspace has no report delivery config", async () => {
    prisma.reportDeliveryConfig.findUnique.mockResolvedValue(null);

    await service.sendIfEnabled("workspace-1");

    expect(mail.send).not.toHaveBeenCalled();
    expect(weeklyReportService.build).not.toHaveBeenCalled();
  });

  it("does nothing when the workspace has opted out (enabled: false)", async () => {
    prisma.reportDeliveryConfig.findUnique.mockResolvedValue({ email: "owner@example.com", enabled: false });

    await service.sendIfEnabled("workspace-1");

    expect(mail.send).not.toHaveBeenCalled();
  });

  it("builds the report, emails it to the configured address, and stamps lastSentAt when enabled", async () => {
    prisma.reportDeliveryConfig.findUnique.mockResolvedValue({ email: "owner@example.com", enabled: true });

    await service.sendIfEnabled("workspace-1");

    expect(weeklyReportService.build).toHaveBeenCalledWith("workspace-1");
    expect(mail.send).toHaveBeenCalledTimes(1);
    const sendArgs = mail.send.mock.calls[0][0];
    expect(sendArgs.to).toBe("owner@example.com");
    expect(sendArgs.subject).toContain("2 new opportunities");
    expect(sendArgs.html).toContain("Manual invoice reconciliation");

    expect(prisma.reportDeliveryConfig.update).toHaveBeenCalledWith({
      where: { workspaceId: "workspace-1" },
      data: { lastSentAt: expect.any(Date) },
    });
  });

  it("propagates a send failure without marking lastSentAt (so a failed send isn't silently treated as delivered)", async () => {
    prisma.reportDeliveryConfig.findUnique.mockResolvedValue({ email: "owner@example.com", enabled: true });
    mail.send.mockRejectedValue(new Error("Resend down"));

    await expect(service.sendIfEnabled("workspace-1")).rejects.toThrow("Resend down");

    expect(prisma.reportDeliveryConfig.update).not.toHaveBeenCalled();
  });
});
