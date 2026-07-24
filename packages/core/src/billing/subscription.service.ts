import { BadRequestException, Injectable, Logger } from "@nestjs/common";
import Stripe from "stripe";
import { SubscriptionStatus, SubscriptionTier, WorkspaceSubscription } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { StripeClient } from "./stripe.client";

/**
 * Owns the Free/Pro subscription lifecycle for a workspace. Reads/writes never throw when
 * Stripe isn't configured except from the two user-initiated actions (checkout/portal) — a
 * workspace with no subscription row yet is lazily treated as Free/Active, covering workspaces
 * created before this feature existed.
 */
@Injectable()
export class SubscriptionService {
  private readonly logger = new Logger(SubscriptionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly stripeClient: StripeClient,
  ) {}

  get enabled(): boolean {
    return this.stripeClient.enabled;
  }

  async getStatus(workspaceId: string): Promise<WorkspaceSubscription> {
    const existing = await this.prisma.workspaceSubscription.findUnique({ where: { workspaceId } });
    if (existing) return existing;
    return this.prisma.workspaceSubscription.create({ data: { workspaceId } });
  }

  async isPro(workspaceId: string): Promise<boolean> {
    const status = await this.getStatus(workspaceId);
    return status.tier === "PRO" && status.status === "ACTIVE";
  }

  async createCheckoutSession(workspaceId: string, successUrl: string, cancelUrl: string): Promise<string> {
    if (!this.stripeClient.stripe) {
      throw new BadRequestException("Stripe is not configured");
    }
    const priceId = process.env.STRIPE_PRO_PRICE_ID;
    if (!priceId) {
      throw new BadRequestException("Stripe is not configured");
    }

    const subscription = await this.getStatus(workspaceId);
    const customerId = subscription.stripeCustomerId ?? (await this.createCustomer(workspaceId));

    const session = await this.stripeClient.stripe.checkout.sessions.create({
      mode: "subscription",
      customer: customerId,
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: successUrl,
      cancel_url: cancelUrl,
      metadata: { workspaceId },
    });

    if (!session.url) {
      throw new BadRequestException("Stripe did not return a checkout URL");
    }
    return session.url;
  }

  async createBillingPortalSession(workspaceId: string, returnUrl: string): Promise<string> {
    if (!this.stripeClient.stripe) {
      throw new BadRequestException("Stripe is not configured");
    }
    const subscription = await this.getStatus(workspaceId);
    if (!subscription.stripeCustomerId) {
      throw new BadRequestException("No billing account yet — upgrade to Pro first");
    }

    const session = await this.stripeClient.stripe.billingPortal.sessions.create({
      customer: subscription.stripeCustomerId,
      return_url: returnUrl,
    });
    return session.url;
  }

  /** Verifies and applies a Stripe webhook event. Never throws on missing config — the rest of the app works without it. */
  async handleWebhookEvent(rawBody: Buffer, signature: string | undefined): Promise<void> {
    if (!this.stripeClient.stripe) return;

    const webhookSecret = process.env.STRIPE_BILLING_WEBHOOK_SECRET;
    if (!webhookSecret || !signature) {
      this.logger.warn("Received a Stripe billing webhook but STRIPE_BILLING_WEBHOOK_SECRET isn't set — ignoring");
      return;
    }

    let event: Stripe.Event;
    try {
      event = this.stripeClient.stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
    } catch (err) {
      throw new BadRequestException(`Webhook signature verification failed: ${(err as Error).message}`);
    }

    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;
        if (session.mode !== "subscription") return;
        const workspaceId = session.metadata?.workspaceId;
        const customerId = typeof session.customer === "string" ? session.customer : session.customer?.id;
        const subscriptionId = typeof session.subscription === "string" ? session.subscription : session.subscription?.id;
        if (!workspaceId || !customerId || !subscriptionId) return;

        const stripeSubscription = await this.stripeClient.stripe.subscriptions.retrieve(subscriptionId);
        await this.upsertFromStripeSubscription(workspaceId, customerId, stripeSubscription);
        return;
      }
      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        const stripeSubscription = event.data.object as Stripe.Subscription;
        const existing = await this.prisma.workspaceSubscription.findFirst({
          where: { stripeSubscriptionId: stripeSubscription.id },
        });
        if (!existing) return;
        await this.upsertFromStripeSubscription(existing.workspaceId, existing.stripeCustomerId ?? undefined, stripeSubscription);
        return;
      }
      default:
        return;
    }
  }

  private async createCustomer(workspaceId: string): Promise<string> {
    if (!this.stripeClient.stripe) {
      throw new BadRequestException("Stripe is not configured");
    }
    const owner = await this.prisma.workspaceMembership.findFirst({
      where: { workspaceId, role: "OWNER" },
      include: { user: { select: { email: true, name: true } } },
    });

    const customer = await this.stripeClient.stripe.customers.create({
      email: owner?.user.email,
      name: owner?.user.name,
      metadata: { workspaceId },
    });

    await this.prisma.workspaceSubscription.update({
      where: { workspaceId },
      data: { stripeCustomerId: customer.id },
    });

    return customer.id;
  }

  private async upsertFromStripeSubscription(
    workspaceId: string,
    customerId: string | undefined,
    stripeSubscription: Stripe.Subscription,
  ): Promise<void> {
    const { tier, status } = mapStripeSubscription(stripeSubscription);
    const currentPeriodEndSeconds = (stripeSubscription as unknown as { current_period_end?: number }).current_period_end;

    await this.prisma.workspaceSubscription.upsert({
      where: { workspaceId },
      create: {
        workspaceId,
        tier,
        status,
        stripeCustomerId: customerId,
        stripeSubscriptionId: stripeSubscription.id,
        currentPeriodEnd: currentPeriodEndSeconds ? new Date(currentPeriodEndSeconds * 1000) : null,
      },
      update: {
        tier,
        status,
        stripeCustomerId: customerId,
        stripeSubscriptionId: stripeSubscription.id,
        currentPeriodEnd: currentPeriodEndSeconds ? new Date(currentPeriodEndSeconds * 1000) : null,
      },
    });
  }
}

export function mapStripeSubscription(stripeSubscription: Stripe.Subscription): {
  tier: SubscriptionTier;
  status: SubscriptionStatus;
} {
  switch (stripeSubscription.status) {
    case "active":
    case "trialing":
      return { tier: "PRO", status: "ACTIVE" };
    case "past_due":
    case "unpaid":
      return { tier: "PRO", status: "PAST_DUE" };
    default:
      return { tier: "FREE", status: "CANCELED" };
  }
}
