import { ScoreAlertService } from "./score-alert.service";
import { PrismaService } from "../prisma/prisma.service";
import { MailClient } from "../mail/mail.client";
import { OpportunityScoreResult } from "../agents/scoring.agent";

function makeScore(totalScore: number): OpportunityScoreResult {
  return {
    demand: 5,
    competition: 5,
    profitability: 5,
    easeOfImplementation: 5,
    aiReadiness: 5,
    recurringRevenue: 5,
    scalability: 5,
    marketGrowth: 5,
    urgency: 5,
    salesDifficulty: 5,
    totalScore,
  };
}

const OPPORTUNITY = { id: "opp-1", problemSummary: "Manual invoice reconciliation" };

describe("ScoreAlertService", () => {
  let prisma: { scoreAlertConfig: { findUnique: jest.Mock } };
  let mail: jest.Mocked<Pick<MailClient, "send">>;
  let fetchMock: jest.Mock;
  let service: ScoreAlertService;

  beforeEach(() => {
    prisma = { scoreAlertConfig: { findUnique: jest.fn() } };
    mail = { send: jest.fn().mockResolvedValue(undefined) };
    fetchMock = jest.fn().mockResolvedValue({ ok: true, status: 200 });
    (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;

    service = new ScoreAlertService(prisma as unknown as PrismaService, mail as unknown as MailClient);
  });

  it("does nothing when the workspace has no alert config", async () => {
    prisma.scoreAlertConfig.findUnique.mockResolvedValue(null);

    await service.notifyIfThresholdCrossed("workspace-1", OPPORTUNITY, makeScore(95));

    expect(fetchMock).not.toHaveBeenCalled();
    expect(mail.send).not.toHaveBeenCalled();
  });

  it("does nothing when the score is below the configured threshold", async () => {
    prisma.scoreAlertConfig.findUnique.mockResolvedValue({
      scoreThreshold: 80,
      webhookEnabled: true,
      webhookUrl: "https://hooks.slack.com/services/x",
      emailEnabled: true,
      email: "owner@example.com",
    });

    await service.notifyIfThresholdCrossed("workspace-1", OPPORTUNITY, makeScore(79));

    expect(fetchMock).not.toHaveBeenCalled();
    expect(mail.send).not.toHaveBeenCalled();
  });

  it("fires when the score is exactly equal to the threshold (boundary: not greater-than)", async () => {
    prisma.scoreAlertConfig.findUnique.mockResolvedValue({
      scoreThreshold: 80,
      webhookEnabled: true,
      webhookUrl: "https://hooks.slack.com/services/x",
      emailEnabled: false,
      email: null,
    });

    await service.notifyIfThresholdCrossed("workspace-1", OPPORTUNITY, makeScore(80));

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("posts a webhook payload readable by both Slack (text) and Discord (content)", async () => {
    prisma.scoreAlertConfig.findUnique.mockResolvedValue({
      scoreThreshold: 80,
      webhookEnabled: true,
      webhookUrl: "https://discord.com/api/webhooks/x",
      emailEnabled: false,
      email: null,
    });

    await service.notifyIfThresholdCrossed("workspace-1", OPPORTUNITY, makeScore(95));

    expect(fetchMock).toHaveBeenCalledWith(
      "https://discord.com/api/webhooks/x",
      expect.objectContaining({ method: "POST" }),
    );
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.text).toContain("Manual invoice reconciliation");
    expect(body.content).toContain("Manual invoice reconciliation");
  });

  it("does not call the webhook when webhookEnabled is false, even with a url present", async () => {
    prisma.scoreAlertConfig.findUnique.mockResolvedValue({
      scoreThreshold: 80,
      webhookEnabled: false,
      webhookUrl: "https://hooks.slack.com/services/x",
      emailEnabled: false,
      email: null,
    });

    await service.notifyIfThresholdCrossed("workspace-1", OPPORTUNITY, makeScore(95));

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends an email with the opportunity summary and score when emailEnabled", async () => {
    prisma.scoreAlertConfig.findUnique.mockResolvedValue({
      scoreThreshold: 80,
      webhookEnabled: false,
      webhookUrl: null,
      emailEnabled: true,
      email: "owner@example.com",
    });

    await service.notifyIfThresholdCrossed("workspace-1", OPPORTUNITY, makeScore(95));

    expect(mail.send).toHaveBeenCalledTimes(1);
    const sendArgs = mail.send.mock.calls[0][0];
    expect(sendArgs.to).toBe("owner@example.com");
    expect(sendArgs.subject).toContain("95/100");
    expect(sendArgs.html).toContain("Manual invoice reconciliation");
  });

  it("sends both channels independently when both are enabled", async () => {
    prisma.scoreAlertConfig.findUnique.mockResolvedValue({
      scoreThreshold: 80,
      webhookEnabled: true,
      webhookUrl: "https://hooks.slack.com/services/x",
      emailEnabled: true,
      email: "owner@example.com",
    });

    await service.notifyIfThresholdCrossed("workspace-1", OPPORTUNITY, makeScore(95));

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(mail.send).toHaveBeenCalledTimes(1);
  });

  it("swallows a webhook failure and still sends the email (one channel's failure doesn't block the other)", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 500 });
    prisma.scoreAlertConfig.findUnique.mockResolvedValue({
      scoreThreshold: 80,
      webhookEnabled: true,
      webhookUrl: "https://hooks.slack.com/services/x",
      emailEnabled: true,
      email: "owner@example.com",
    });

    await expect(service.notifyIfThresholdCrossed("workspace-1", OPPORTUNITY, makeScore(95))).resolves.toBeUndefined();

    expect(mail.send).toHaveBeenCalledTimes(1);
  });

  it("never throws, even when the config lookup itself fails", async () => {
    prisma.scoreAlertConfig.findUnique.mockRejectedValue(new Error("DB down"));

    await expect(service.notifyIfThresholdCrossed("workspace-1", OPPORTUNITY, makeScore(95))).resolves.toBeUndefined();
  });

  it("never throws when the email send rejects", async () => {
    mail.send.mockRejectedValue(new Error("Resend down"));
    prisma.scoreAlertConfig.findUnique.mockResolvedValue({
      scoreThreshold: 80,
      webhookEnabled: false,
      webhookUrl: null,
      emailEnabled: true,
      email: "owner@example.com",
    });

    await expect(service.notifyIfThresholdCrossed("workspace-1", OPPORTUNITY, makeScore(95))).resolves.toBeUndefined();
  });
});
