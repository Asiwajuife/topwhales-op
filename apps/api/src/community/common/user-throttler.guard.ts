import { Injectable } from "@nestjs/common";
import { ThrottlerGuard } from "@nestjs/throttler";

/**
 * Keys the throttle bucket by authenticated user id instead of IP — every route
 * this guards sits behind JwtAuthGuard already, so req.user is always populated.
 * Per-IP throttling (the library default) under-blocks proxied abuse and
 * over-blocks legitimate users sharing an office/NAT IP.
 */
@Injectable()
export class UserThrottlerGuard extends ThrottlerGuard {
  protected async getTracker(req: Record<string, unknown>): Promise<string> {
    const user = req.user as { userId?: string } | undefined;
    return user?.userId ?? (req.ip as string);
  }
}
