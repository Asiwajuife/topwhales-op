import { Injectable } from "@nestjs/common";
import Stripe from "stripe";

/** Thin wrapper around the Stripe SDK. `stripe` is null when STRIPE_SECRET_KEY isn't set, so callers can treat payments as an optional feature. */
@Injectable()
export class StripeClient {
  readonly stripe: Stripe | null;

  constructor() {
    const apiKey = process.env.STRIPE_SECRET_KEY;
    this.stripe = apiKey ? new Stripe(apiKey) : null;
  }

  get enabled(): boolean {
    return this.stripe !== null;
  }
}
