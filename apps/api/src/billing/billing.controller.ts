import { Controller, ForbiddenException, Get, Post, UseGuards } from "@nestjs/common";
import { PrismaService, SubscriptionService, FREE_TIER_LIMITS } from "@topwhales-op/core";
import { JwtAuthGuard } from "@/auth/guards/jwt-auth.guard";
import { CurrentUser, AuthUser } from "@/auth/decorators/current-user.decorator";

function startOfMonth(): Date {
  const date = new Date();
  date.setUTCDate(1);
  date.setUTCHours(0, 0, 0, 0);
  return date;
}

@UseGuards(JwtAuthGuard)
@Controller("settings/billing")
export class BillingController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly subscriptions: SubscriptionService,
  ) {}

  @Get()
  async get(@CurrentUser() user: AuthUser) {
    const [subscription, seatsUsed, runsThisMonth] = await Promise.all([
      this.subscriptions.getStatus(user.workspaceId),
      this.prisma.workspaceMembership.count({ where: { workspaceId: user.workspaceId } }),
      this.prisma.researchRun.count({ where: { workspaceId: user.workspaceId, startedAt: { gte: startOfMonth() } } }),
    ]);

    const isPro = subscription.tier === "PRO" && subscription.status === "ACTIVE";
    return {
      tier: subscription.tier,
      status: subscription.status,
      currentPeriodEnd: subscription.currentPeriodEnd,
      seatsUsed,
      seatLimit: isPro ? null : FREE_TIER_LIMITS.maxSeats,
      runsThisMonth,
      runLimit: isPro ? null : FREE_TIER_LIMITS.maxResearchRunsPerMonth,
      checkoutEnabled: this.subscriptions.enabled,
    };
  }

  @Post("checkout")
  async checkout(@CurrentUser() user: AuthUser) {
    if (user.role !== "OWNER") {
      throw new ForbiddenException("Only the workspace owner can manage billing");
    }
    const webOrigin = process.env.WEB_ORIGIN ?? "http://localhost:3000";
    const url = await this.subscriptions.createCheckoutSession(
      user.workspaceId,
      `${webOrigin}/dashboard/settings?checkout=success`,
      `${webOrigin}/dashboard/settings?checkout=canceled`,
    );
    return { url };
  }

  @Post("portal")
  async portal(@CurrentUser() user: AuthUser) {
    if (user.role !== "OWNER") {
      throw new ForbiddenException("Only the workspace owner can manage billing");
    }
    const webOrigin = process.env.WEB_ORIGIN ?? "http://localhost:3000";
    const url = await this.subscriptions.createBillingPortalSession(user.workspaceId, `${webOrigin}/dashboard/settings`);
    return { url };
  }
}
