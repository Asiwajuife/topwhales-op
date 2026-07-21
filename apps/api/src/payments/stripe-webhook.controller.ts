import { BadRequestException, Controller, Headers, Post, RawBodyRequest, Req } from "@nestjs/common";
import type { Request } from "express";
import { PaymentService } from "@topwhales-op/core";

/** Unauthenticated by design — Stripe calls this directly, and the payload is instead verified via its signature. */
@Controller("webhooks/stripe")
export class StripeWebhookController {
  constructor(private readonly payments: PaymentService) {}

  @Post()
  async handle(@Req() req: RawBodyRequest<Request>, @Headers("stripe-signature") signature?: string) {
    if (!req.rawBody) {
      throw new BadRequestException("Missing raw request body");
    }
    await this.payments.handleWebhookEvent(req.rawBody, signature);
    return { received: true };
  }
}
