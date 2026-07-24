import { ForbiddenException } from "@nestjs/common";
import { WorkspaceSubscription } from "@prisma/client";
import { PrismaService, SubscriptionService } from "@topwhales-op/core";
import { AuthUser } from "@/auth/decorators/current-user.decorator";
import { BillingController } from "./billing.controller";

function makeSubscription(overrides: Partial<WorkspaceSubscription>): WorkspaceSubscription {
  return {
    id: "sub-row-1",
    workspaceId: "ws-1",
    tier: "FREE",
    status: "ACTIVE",
    stripeCustomerId: null,
    stripeSubscriptionId: null,
    currentPeriodEnd: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

const owner: AuthUser = { userId: "user-owner", workspaceId: "ws-1", email: "owner@example.com", role: "OWNER" as const };
const member: AuthUser = { userId: "user-member", workspaceId: "ws-1", email: "member@example.com", role: "MEMBER" as const };

describe("BillingController", () => {
  let prisma: { workspaceMembership: { count: jest.Mock }; researchRun: { count: jest.Mock } };
  let subscriptions: jest.Mocked<Pick<SubscriptionService, "getStatus" | "createCheckoutSession" | "createBillingPortalSession"> & { enabled: boolean }>;
  let controller: BillingController;

  beforeEach(() => {
    prisma = { workspaceMembership: { count: jest.fn() }, researchRun: { count: jest.fn() } };
    subscriptions = {
      getStatus: jest.fn(),
      createCheckoutSession: jest.fn(),
      createBillingPortalSession: jest.fn(),
      enabled: true,
    };
    controller = new BillingController(prisma as unknown as PrismaService, subscriptions as unknown as SubscriptionService);
  });

  describe("get", () => {
    it("reports Free-tier limits when not on Pro", async () => {
      subscriptions.getStatus.mockResolvedValue(makeSubscription({ tier: "FREE", status: "ACTIVE" }));
      prisma.workspaceMembership.count.mockResolvedValue(1);
      prisma.researchRun.count.mockResolvedValue(3);

      const result = await controller.get(member);

      expect(result).toMatchObject({ tier: "FREE", seatsUsed: 1, seatLimit: 2, runsThisMonth: 3, runLimit: 10, checkoutEnabled: true });
    });

    it("reports unlimited (null) limits when on an active Pro subscription", async () => {
      subscriptions.getStatus.mockResolvedValue(makeSubscription({ tier: "PRO", status: "ACTIVE" }));
      prisma.workspaceMembership.count.mockResolvedValue(5);
      prisma.researchRun.count.mockResolvedValue(200);

      const result = await controller.get(member);

      expect(result.seatLimit).toBeNull();
      expect(result.runLimit).toBeNull();
    });

    it("still reports Free-tier limits when Pro but past due", async () => {
      subscriptions.getStatus.mockResolvedValue(makeSubscription({ tier: "PRO", status: "PAST_DUE" }));
      prisma.workspaceMembership.count.mockResolvedValue(1);
      prisma.researchRun.count.mockResolvedValue(1);

      const result = await controller.get(member);

      expect(result.seatLimit).toBe(2);
      expect(result.runLimit).toBe(10);
    });
  });

  describe("checkout", () => {
    it("rejects non-owners", async () => {
      await expect(controller.checkout(member)).rejects.toThrow(ForbiddenException);
      expect(subscriptions.createCheckoutSession).not.toHaveBeenCalled();
    });

    it("returns the checkout url for the owner", async () => {
      subscriptions.createCheckoutSession.mockResolvedValue("https://checkout.stripe.com/abc");

      const result = await controller.checkout(owner);

      expect(result).toEqual({ url: "https://checkout.stripe.com/abc" });
      expect(subscriptions.createCheckoutSession).toHaveBeenCalledWith(
        "ws-1",
        expect.stringContaining("/dashboard/settings"),
        expect.stringContaining("/dashboard/settings"),
      );
    });
  });

  describe("portal", () => {
    it("rejects non-owners", async () => {
      await expect(controller.portal(member)).rejects.toThrow(ForbiddenException);
      expect(subscriptions.createBillingPortalSession).not.toHaveBeenCalled();
    });

    it("returns the portal url for the owner", async () => {
      subscriptions.createBillingPortalSession.mockResolvedValue("https://billing.stripe.com/p/session");

      const result = await controller.portal(owner);

      expect(result).toEqual({ url: "https://billing.stripe.com/p/session" });
    });
  });
});
