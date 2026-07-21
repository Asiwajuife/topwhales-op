import { BadRequestException, Injectable, Logger } from "@nestjs/common";
import Stripe from "stripe";
import { PrismaService } from "../prisma/prisma.service";
import { StripeClient } from "./stripe.client";

/** Creates and tracks Stripe Payment Links for a service package's build fee, and applies status updates from Stripe webhooks. A no-op (never throws from the webhook path) when Stripe isn't configured, so the rest of the app works without it. */
@Injectable()
export class PaymentService {
  private readonly logger = new Logger(PaymentService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly stripeClient: StripeClient,
  ) {}

  get enabled(): boolean {
    return this.stripeClient.enabled;
  }

  async createPaymentRequest(servicePackageId: string, servicePackageName: string, amountCents: number, currency: string) {
    if (!this.stripeClient.stripe) {
      throw new BadRequestException("Stripe is not configured");
    }

    const paymentLink = await this.stripeClient.stripe.paymentLinks.create({
      line_items: [
        {
          price_data: {
            currency,
            unit_amount: amountCents,
            product_data: { name: `${servicePackageName} — build fee` },
          },
          quantity: 1,
        },
      ],
      metadata: { servicePackageId },
    });

    return this.prisma.paymentRequest.upsert({
      where: { servicePackageId },
      create: {
        servicePackageId,
        amountCents,
        currency,
        stripePaymentLinkId: paymentLink.id,
        stripePaymentLinkUrl: paymentLink.url,
      },
      update: {
        amountCents,
        currency,
        stripePaymentLinkId: paymentLink.id,
        stripePaymentLinkUrl: paymentLink.url,
        status: "PENDING",
        paidAt: null,
        stripeCheckoutSessionId: null,
      },
    });
  }

  /** Verifies and applies a Stripe webhook event. Never throws on missing config — an unconfigured/misconfigured webhook just means statuses don't auto-update. */
  async handleWebhookEvent(rawBody: Buffer, signature: string | undefined): Promise<void> {
    if (!this.stripeClient.stripe) return;

    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!webhookSecret || !signature) {
      this.logger.warn("Received a Stripe webhook but STRIPE_WEBHOOK_SECRET isn't set — ignoring");
      return;
    }

    let event: Stripe.Event;
    try {
      event = this.stripeClient.stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
    } catch (err) {
      throw new BadRequestException(`Webhook signature verification failed: ${(err as Error).message}`);
    }

    if (event.type !== "checkout.session.completed") return;

    const session = event.data.object as Stripe.Checkout.Session;
    const paymentLinkId = typeof session.payment_link === "string" ? session.payment_link : session.payment_link?.id;
    if (!paymentLinkId) return;

    await this.prisma.paymentRequest.updateMany({
      where: { stripePaymentLinkId: paymentLinkId },
      data: { status: "PAID", paidAt: new Date(), stripeCheckoutSessionId: session.id },
    });
  }
}
