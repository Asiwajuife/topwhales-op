import { OpportunityWebhookService, OpportunityWebhookOpportunity } from "./opportunity-webhook.service";
import { PrismaService } from "../prisma/prisma.service";

function makeOpportunity(): OpportunityWebhookOpportunity {
  return {
    id: "opp-1",
    workspaceId: "workspace-1",
    signalId: null,
    companyId: null,
    problemSummary: "Manual invoice reconciliation",
    businessImpact: "15 hours/week lost",
    rootCause: "No integration between the billing tool and the ERP",
    currentProcess: "Finance re-enters every invoice by hand",
    recommendedSolution: "Automated invoice-to-ERP sync",
    recommendedLLM: "claude-sonnet-5",
    recommendedTools: ["Zapier"],
    complexity: "low",
    estDevTime: "2 weeks",
    status: "INTERESTED",
    createdAt: new Date("2026-07-14T09:00:00Z"),
    updatedAt: new Date("2026-07-21T12:00:00Z"),
    score: null,
    servicePackage: null,
    signal: null,
    company: null,
  } as unknown as OpportunityWebhookOpportunity;
}

describe("OpportunityWebhookService", () => {
  let prisma: { workspace: { findUnique: jest.Mock } };
  let fetchMock: jest.Mock;
  let service: OpportunityWebhookService;

  beforeEach(() => {
    prisma = { workspace: { findUnique: jest.fn() } };
    fetchMock = jest.fn().mockResolvedValue({ ok: true, status: 200 });
    (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;

    service = new OpportunityWebhookService(prisma as unknown as PrismaService);
  });

  it("does nothing when the workspace has no webhook URL configured", async () => {
    prisma.workspace.findUnique.mockResolvedValue({ opportunityWebhookUrl: null });

    await service.notifyInterested("workspace-1", makeOpportunity());

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does nothing when the workspace isn't found", async () => {
    prisma.workspace.findUnique.mockResolvedValue(null);

    await service.notifyInterested("workspace-1", makeOpportunity());

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("posts the opportunity payload to the configured webhook URL", async () => {
    prisma.workspace.findUnique.mockResolvedValue({ opportunityWebhookUrl: "https://hooks.zapier.com/hooks/catch/x" });
    const opportunity = makeOpportunity();

    await service.notifyInterested("workspace-1", opportunity);

    expect(fetchMock).toHaveBeenCalledWith(
      "https://hooks.zapier.com/hooks/catch/x",
      expect.objectContaining({
        method: "POST",
        headers: { "Content-Type": "application/json" },
      }),
    );
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.event).toBe("opportunity.interested");
    expect(typeof body.timestamp).toBe("string");
    expect(body.opportunity.id).toBe("opp-1");
    expect(body.opportunity.problemSummary).toBe("Manual invoice reconciliation");
  });

  it("logs a warning but does not throw when the webhook responds with a non-2xx status", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 500 });
    prisma.workspace.findUnique.mockResolvedValue({ opportunityWebhookUrl: "https://hooks.zapier.com/hooks/catch/x" });

    await expect(service.notifyInterested("workspace-1", makeOpportunity())).resolves.toBeUndefined();
  });

  it("logs a warning but does not throw when the fetch call itself rejects", async () => {
    fetchMock.mockRejectedValue(new Error("network down"));
    prisma.workspace.findUnique.mockResolvedValue({ opportunityWebhookUrl: "https://hooks.zapier.com/hooks/catch/x" });

    await expect(service.notifyInterested("workspace-1", makeOpportunity())).resolves.toBeUndefined();
  });

  it("never throws even when the workspace lookup itself fails", async () => {
    prisma.workspace.findUnique.mockRejectedValue(new Error("DB down"));

    await expect(service.notifyInterested("workspace-1", makeOpportunity())).resolves.toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
