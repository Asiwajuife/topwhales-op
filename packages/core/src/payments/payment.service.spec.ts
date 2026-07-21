import { BadRequestException } from "@nestjs/common";
import { PaymentService } from "./payment.service";
import { StripeClient } from "./stripe.client";
import { PrismaService } from "../prisma/prisma.service";

function makeCheckoutCompletedEvent(paymentLink: string | { id: string } | null) {
  return {
    type: "checkout.session.completed",
    data: {
      object: {
        id: "cs_test_123",
        payment_link: paymentLink,
      },
    },
  };
}

describe("PaymentService", () => {
  let prisma: { paymentRequest: { upsert: jest.Mock; updateMany: jest.Mock } };
  let stripeClient: { stripe: { paymentLinks: { create: jest.Mock }; webhooks: { constructEvent: jest.Mock } } | null };
  let service: PaymentService;
  const originalWebhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  beforeEach(() => {
    prisma = {
      paymentRequest: {
        upsert: jest.fn().mockResolvedValue({ id: "pr-1" }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };
    stripeClient = {
      stripe: {
        paymentLinks: { create: jest.fn() },
        webhooks: { constructEvent: jest.fn() },
      },
    };
    process.env.STRIPE_WEBHOOK_SECRET = "whsec_test";

    service = new PaymentService(prisma as unknown as PrismaService, stripeClient as unknown as StripeClient);
  });

  afterEach(() => {
    process.env.STRIPE_WEBHOOK_SECRET = originalWebhookSecret;
  });

  describe("createPaymentRequest", () => {
    it("throws when Stripe isn't configured", async () => {
      stripeClient.stripe = null;

      await expect(service.createPaymentRequest("sp-1", "Onboarding Autopilot", 500000, "usd")).rejects.toThrow(BadRequestException);
      expect(prisma.paymentRequest.upsert).not.toHaveBeenCalled();
    });

    it("creates a Stripe payment link with the correct amount and product name", async () => {
      stripeClient.stripe!.paymentLinks.create.mockResolvedValue({ id: "plink_1", url: "https://buy.stripe.com/plink_1" });

      await service.createPaymentRequest("sp-1", "Onboarding Autopilot", 500000, "usd");

      expect(stripeClient.stripe!.paymentLinks.create).toHaveBeenCalledWith(
        expect.objectContaining({
          line_items: [
            expect.objectContaining({
              price_data: expect.objectContaining({
                currency: "usd",
                unit_amount: 500000,
                product_data: { name: "Onboarding Autopilot — build fee" },
              }),
              quantity: 1,
            }),
          ],
          metadata: { servicePackageId: "sp-1" },
        }),
      );
    });

    it("upserts a PaymentRequest keyed by servicePackageId with the returned link details", async () => {
      stripeClient.stripe!.paymentLinks.create.mockResolvedValue({ id: "plink_1", url: "https://buy.stripe.com/plink_1" });

      await service.createPaymentRequest("sp-1", "Onboarding Autopilot", 500000, "usd");

      expect(prisma.paymentRequest.upsert).toHaveBeenCalledWith({
        where: { servicePackageId: "sp-1" },
        create: {
          servicePackageId: "sp-1",
          amountCents: 500000,
          currency: "usd",
          stripePaymentLinkId: "plink_1",
          stripePaymentLinkUrl: "https://buy.stripe.com/plink_1",
        },
        update: {
          amountCents: 500000,
          currency: "usd",
          stripePaymentLinkId: "plink_1",
          stripePaymentLinkUrl: "https://buy.stripe.com/plink_1",
          status: "PENDING",
          paidAt: null,
          stripeCheckoutSessionId: null,
        },
      });
    });
  });

  describe("handleWebhookEvent", () => {
    it("does nothing when Stripe isn't configured", async () => {
      stripeClient.stripe = null;

      await service.handleWebhookEvent(Buffer.from("{}"), "sig");

      expect(prisma.paymentRequest.updateMany).not.toHaveBeenCalled();
    });

    it("does nothing when STRIPE_WEBHOOK_SECRET isn't set", async () => {
      delete process.env.STRIPE_WEBHOOK_SECRET;

      await service.handleWebhookEvent(Buffer.from("{}"), "sig");

      expect(stripeClient.stripe!.webhooks.constructEvent).not.toHaveBeenCalled();
      expect(prisma.paymentRequest.updateMany).not.toHaveBeenCalled();
    });

    it("does nothing when the signature header is missing", async () => {
      await service.handleWebhookEvent(Buffer.from("{}"), undefined);

      expect(stripeClient.stripe!.webhooks.constructEvent).not.toHaveBeenCalled();
    });

    it("throws when signature verification fails", async () => {
      stripeClient.stripe!.webhooks.constructEvent.mockImplementation(() => {
        throw new Error("bad signature");
      });

      await expect(service.handleWebhookEvent(Buffer.from("{}"), "bad-sig")).rejects.toThrow(BadRequestException);
      expect(prisma.paymentRequest.updateMany).not.toHaveBeenCalled();
    });

    it("marks the matching PaymentRequest PAID when payment_link is a string id", async () => {
      stripeClient.stripe!.webhooks.constructEvent.mockReturnValue(makeCheckoutCompletedEvent("plink_1"));

      await service.handleWebhookEvent(Buffer.from("{}"), "sig");

      expect(prisma.paymentRequest.updateMany).toHaveBeenCalledWith({
        where: { stripePaymentLinkId: "plink_1" },
        data: { status: "PAID", paidAt: expect.any(Date), stripeCheckoutSessionId: "cs_test_123" },
      });
    });

    it("marks the matching PaymentRequest PAID when payment_link is an expanded object", async () => {
      stripeClient.stripe!.webhooks.constructEvent.mockReturnValue(makeCheckoutCompletedEvent({ id: "plink_2" }));

      await service.handleWebhookEvent(Buffer.from("{}"), "sig");

      expect(prisma.paymentRequest.updateMany).toHaveBeenCalledWith({
        where: { stripePaymentLinkId: "plink_2" },
        data: { status: "PAID", paidAt: expect.any(Date), stripeCheckoutSessionId: "cs_test_123" },
      });
    });

    it("does nothing when the completed session has no payment_link", async () => {
      stripeClient.stripe!.webhooks.constructEvent.mockReturnValue(makeCheckoutCompletedEvent(null));

      await service.handleWebhookEvent(Buffer.from("{}"), "sig");

      expect(prisma.paymentRequest.updateMany).not.toHaveBeenCalled();
    });

    it("ignores event types other than checkout.session.completed", async () => {
      stripeClient.stripe!.webhooks.constructEvent.mockReturnValue({ type: "payment_intent.succeeded", data: { object: {} } });

      await service.handleWebhookEvent(Buffer.from("{}"), "sig");

      expect(prisma.paymentRequest.updateMany).not.toHaveBeenCalled();
    });
  });
});
