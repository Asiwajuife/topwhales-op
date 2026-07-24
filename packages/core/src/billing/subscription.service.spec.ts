import { BadRequestException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { StripeClient } from "./stripe.client";
import { SubscriptionService, mapStripeSubscription } from "./subscription.service";

function makeStripeMock() {
  return {
    checkout: { sessions: { create: jest.fn() } },
    billingPortal: { sessions: { create: jest.fn() } },
    customers: { create: jest.fn() },
    subscriptions: { retrieve: jest.fn() },
    webhooks: { constructEvent: jest.fn() },
  };
}

describe("SubscriptionService", () => {
  let prisma: {
    workspaceSubscription: { findUnique: jest.Mock; create: jest.Mock; update: jest.Mock; upsert: jest.Mock; findFirst: jest.Mock };
    workspaceMembership: { findFirst: jest.Mock };
  };
  let stripeClient: { stripe: ReturnType<typeof makeStripeMock> | null; enabled: boolean };
  let service: SubscriptionService;

  beforeEach(() => {
    prisma = {
      workspaceSubscription: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn().mockResolvedValue({}),
        upsert: jest.fn(),
        findFirst: jest.fn(),
      },
      workspaceMembership: { findFirst: jest.fn() },
    };
    stripeClient = { stripe: makeStripeMock(), enabled: true };
    service = new SubscriptionService(prisma as unknown as PrismaService, stripeClient as unknown as StripeClient);
  });

  describe("getStatus", () => {
    it("returns the existing subscription row if one exists", async () => {
      const existing = { workspaceId: "ws-1", tier: "PRO", status: "ACTIVE" };
      prisma.workspaceSubscription.findUnique.mockResolvedValue(existing);

      const result = await service.getStatus("ws-1");

      expect(result).toBe(existing);
      expect(prisma.workspaceSubscription.create).not.toHaveBeenCalled();
    });

    it("lazily creates a default Free/Active row when none exists (covers pre-existing workspaces)", async () => {
      prisma.workspaceSubscription.findUnique.mockResolvedValue(null);
      prisma.workspaceSubscription.create.mockResolvedValue({ workspaceId: "ws-1", tier: "FREE", status: "ACTIVE" });

      const result = await service.getStatus("ws-1");

      expect(prisma.workspaceSubscription.create).toHaveBeenCalledWith({ data: { workspaceId: "ws-1" } });
      expect(result.tier).toBe("FREE");
    });
  });

  describe("isPro", () => {
    it.each([
      ["FREE", "ACTIVE", false],
      ["PRO", "ACTIVE", true],
      ["PRO", "PAST_DUE", false],
      ["PRO", "CANCELED", false],
      ["FREE", "CANCELED", false],
    ])("tier=%s status=%s -> %s", async (tier, status, expected) => {
      prisma.workspaceSubscription.findUnique.mockResolvedValue({ workspaceId: "ws-1", tier, status });

      await expect(service.isPro("ws-1")).resolves.toBe(expected);
    });
  });

  describe("createCheckoutSession", () => {
    const originalPriceId = process.env.STRIPE_PRO_PRICE_ID;
    afterEach(() => {
      if (originalPriceId === undefined) delete process.env.STRIPE_PRO_PRICE_ID;
      else process.env.STRIPE_PRO_PRICE_ID = originalPriceId;
    });

    it("throws when Stripe isn't configured", async () => {
      stripeClient.stripe = null;
      process.env.STRIPE_PRO_PRICE_ID = "price_123";

      await expect(service.createCheckoutSession("ws-1", "https://x/success", "https://x/cancel")).rejects.toThrow(
        BadRequestException,
      );
    });

    it("throws when no Pro price id is configured", async () => {
      delete process.env.STRIPE_PRO_PRICE_ID;

      await expect(service.createCheckoutSession("ws-1", "https://x/success", "https://x/cancel")).rejects.toThrow(
        BadRequestException,
      );
    });

    it("creates a new Stripe customer when the workspace has none yet, then a subscription checkout session", async () => {
      process.env.STRIPE_PRO_PRICE_ID = "price_123";
      prisma.workspaceSubscription.findUnique.mockResolvedValue({ workspaceId: "ws-1", stripeCustomerId: null });
      prisma.workspaceMembership.findFirst.mockResolvedValue({ user: { email: "owner@example.com", name: "Owner" } });
      stripeClient.stripe!.customers.create.mockResolvedValue({ id: "cus_new" });
      stripeClient.stripe!.checkout.sessions.create.mockResolvedValue({ url: "https://checkout.stripe.com/abc" });

      const url = await service.createCheckoutSession("ws-1", "https://x/success", "https://x/cancel");

      expect(stripeClient.stripe!.customers.create).toHaveBeenCalledWith(
        expect.objectContaining({ email: "owner@example.com", metadata: { workspaceId: "ws-1" } }),
      );
      expect(stripeClient.stripe!.checkout.sessions.create).toHaveBeenCalledWith(
        expect.objectContaining({
          mode: "subscription",
          customer: "cus_new",
          line_items: [{ price: "price_123", quantity: 1 }],
          metadata: { workspaceId: "ws-1" },
        }),
      );
      expect(url).toBe("https://checkout.stripe.com/abc");
    });

    it("reuses an existing Stripe customer id without creating a new one", async () => {
      process.env.STRIPE_PRO_PRICE_ID = "price_123";
      prisma.workspaceSubscription.findUnique.mockResolvedValue({ workspaceId: "ws-1", stripeCustomerId: "cus_existing" });
      stripeClient.stripe!.checkout.sessions.create.mockResolvedValue({ url: "https://checkout.stripe.com/xyz" });

      await service.createCheckoutSession("ws-1", "https://x/success", "https://x/cancel");

      expect(stripeClient.stripe!.customers.create).not.toHaveBeenCalled();
      expect(stripeClient.stripe!.checkout.sessions.create).toHaveBeenCalledWith(
        expect.objectContaining({ customer: "cus_existing" }),
      );
    });
  });

  describe("createBillingPortalSession", () => {
    it("throws when Stripe isn't configured", async () => {
      stripeClient.stripe = null;

      await expect(service.createBillingPortalSession("ws-1", "https://x")).rejects.toThrow(BadRequestException);
    });

    it("throws when the workspace has no Stripe customer yet", async () => {
      prisma.workspaceSubscription.findUnique.mockResolvedValue({ workspaceId: "ws-1", stripeCustomerId: null });

      await expect(service.createBillingPortalSession("ws-1", "https://x")).rejects.toThrow(BadRequestException);
    });

    it("returns the portal session url for an existing customer", async () => {
      prisma.workspaceSubscription.findUnique.mockResolvedValue({ workspaceId: "ws-1", stripeCustomerId: "cus_1" });
      stripeClient.stripe!.billingPortal.sessions.create.mockResolvedValue({ url: "https://billing.stripe.com/p/session" });

      const url = await service.createBillingPortalSession("ws-1", "https://x");

      expect(stripeClient.stripe!.billingPortal.sessions.create).toHaveBeenCalledWith({
        customer: "cus_1",
        return_url: "https://x",
      });
      expect(url).toBe("https://billing.stripe.com/p/session");
    });
  });

  describe("handleWebhookEvent", () => {
    const originalSecret = process.env.STRIPE_BILLING_WEBHOOK_SECRET;
    afterEach(() => {
      if (originalSecret === undefined) delete process.env.STRIPE_BILLING_WEBHOOK_SECRET;
      else process.env.STRIPE_BILLING_WEBHOOK_SECRET = originalSecret;
    });

    it("no-ops when Stripe isn't configured", async () => {
      stripeClient.stripe = null;

      await expect(service.handleWebhookEvent(Buffer.from(""), "sig")).resolves.toBeUndefined();
    });

    it("no-ops when the webhook secret isn't set", async () => {
      delete process.env.STRIPE_BILLING_WEBHOOK_SECRET;

      await expect(service.handleWebhookEvent(Buffer.from(""), "sig")).resolves.toBeUndefined();
      expect(stripeClient.stripe!.webhooks.constructEvent).not.toHaveBeenCalled();
    });

    it("throws on an invalid signature", async () => {
      process.env.STRIPE_BILLING_WEBHOOK_SECRET = "whsec_test";
      stripeClient.stripe!.webhooks.constructEvent.mockImplementation(() => {
        throw new Error("bad signature");
      });

      await expect(service.handleWebhookEvent(Buffer.from(""), "sig")).rejects.toThrow(BadRequestException);
    });

    it("upserts a Pro/Active subscription on checkout.session.completed for a subscription-mode session", async () => {
      process.env.STRIPE_BILLING_WEBHOOK_SECRET = "whsec_test";
      stripeClient.stripe!.webhooks.constructEvent.mockReturnValue({
        type: "checkout.session.completed",
        data: {
          object: {
            mode: "subscription",
            metadata: { workspaceId: "ws-1" },
            customer: "cus_1",
            subscription: "sub_1",
          },
        },
      });
      stripeClient.stripe!.subscriptions.retrieve.mockResolvedValue({
        id: "sub_1",
        status: "active",
        current_period_end: 1893456000,
      });
      prisma.workspaceSubscription.upsert.mockResolvedValue({});

      await service.handleWebhookEvent(Buffer.from(""), "sig");

      expect(prisma.workspaceSubscription.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { workspaceId: "ws-1" },
          create: expect.objectContaining({ tier: "PRO", status: "ACTIVE", stripeCustomerId: "cus_1", stripeSubscriptionId: "sub_1" }),
          update: expect.objectContaining({ tier: "PRO", status: "ACTIVE", stripeCustomerId: "cus_1", stripeSubscriptionId: "sub_1" }),
        }),
      );
    });

    it("ignores checkout.session.completed for a non-subscription (e.g. one-off payment) session", async () => {
      process.env.STRIPE_BILLING_WEBHOOK_SECRET = "whsec_test";
      stripeClient.stripe!.webhooks.constructEvent.mockReturnValue({
        type: "checkout.session.completed",
        data: { object: { mode: "payment" } },
      });

      await service.handleWebhookEvent(Buffer.from(""), "sig");

      expect(prisma.workspaceSubscription.upsert).not.toHaveBeenCalled();
    });

    it("downgrades to Free/Canceled on customer.subscription.deleted", async () => {
      process.env.STRIPE_BILLING_WEBHOOK_SECRET = "whsec_test";
      stripeClient.stripe!.webhooks.constructEvent.mockReturnValue({
        type: "customer.subscription.deleted",
        data: { object: { id: "sub_1", status: "canceled" } },
      });
      prisma.workspaceSubscription.findFirst.mockResolvedValue({ workspaceId: "ws-1", stripeCustomerId: "cus_1" });

      await service.handleWebhookEvent(Buffer.from(""), "sig");

      expect(prisma.workspaceSubscription.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          update: expect.objectContaining({ tier: "FREE", status: "CANCELED" }),
        }),
      );
    });

    it("ignores subscription-updated events for a subscription id it doesn't recognize", async () => {
      process.env.STRIPE_BILLING_WEBHOOK_SECRET = "whsec_test";
      stripeClient.stripe!.webhooks.constructEvent.mockReturnValue({
        type: "customer.subscription.updated",
        data: { object: { id: "sub_unknown", status: "active" } },
      });
      prisma.workspaceSubscription.findFirst.mockResolvedValue(null);

      await service.handleWebhookEvent(Buffer.from(""), "sig");

      expect(prisma.workspaceSubscription.upsert).not.toHaveBeenCalled();
    });

    it("ignores unrelated event types", async () => {
      process.env.STRIPE_BILLING_WEBHOOK_SECRET = "whsec_test";
      stripeClient.stripe!.webhooks.constructEvent.mockReturnValue({ type: "invoice.paid", data: { object: {} } });

      await service.handleWebhookEvent(Buffer.from(""), "sig");

      expect(prisma.workspaceSubscription.upsert).not.toHaveBeenCalled();
    });
  });
});

describe("mapStripeSubscription", () => {
  it.each([
    ["active", "PRO", "ACTIVE"],
    ["trialing", "PRO", "ACTIVE"],
    ["past_due", "PRO", "PAST_DUE"],
    ["unpaid", "PRO", "PAST_DUE"],
    ["canceled", "FREE", "CANCELED"],
    ["incomplete_expired", "FREE", "CANCELED"],
  ])("Stripe status %s -> tier %s, status %s", (stripeStatus, tier, status) => {
    expect(mapStripeSubscription({ status: stripeStatus } as any)).toEqual({ tier, status });
  });
});
