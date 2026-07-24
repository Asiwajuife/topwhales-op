import { BadRequestException, Controller, Headers, Post, RawBodyRequest, Req } from "@nestjs/common";
import type { Request } from "express";
import { SubscriptionService } from "@topwhales-op/core";

/** Unauthenticated by design — Stripe calls this directly, and the payload is instead verified via its signature. */
@Controller("webhooks/stripe-billing")
export class BillingWebhookController {
  constructor(private readonly subscriptions: SubscriptionService) {}

  @Post()
  async handle(@Req() req: RawBodyRequest<Request>, @Headers("stripe-signature") signature?: string) {
    if (!req.rawBody) {
      throw new BadRequestException("Missing raw request body");
    }
    await this.subscriptions.handleWebhookEvent(req.rawBody, signature);
    return { received: true };
  }
}
