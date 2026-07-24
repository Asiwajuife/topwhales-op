import { ForbiddenException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { FREE_TIER_LIMITS } from "./free-tier-limits";
import { SubscriptionService } from "./subscription.service";

/** Throws if adding another seat would put a Free-tier workspace over its seat limit. No-op for Pro. */
export async function assertSeatAvailable(
  prisma: PrismaService,
  subscriptions: SubscriptionService,
  workspaceId: string,
): Promise<void> {
  if (await subscriptions.isPro(workspaceId)) return;

  const seatCount = await prisma.workspaceMembership.count({ where: { workspaceId } });
  if (seatCount >= FREE_TIER_LIMITS.maxSeats) {
    throw new ForbiddenException(
      `Free plan is limited to ${FREE_TIER_LIMITS.maxSeats} seats — upgrade to Pro to add more teammates.`,
    );
  }
}

/** Throws if this workspace has already used its monthly research-run allowance on the Free tier. No-op for Pro. */
export async function assertCanRunResearch(
  prisma: PrismaService,
  subscriptions: SubscriptionService,
  workspaceId: string,
): Promise<void> {
  if (await subscriptions.isPro(workspaceId)) return;

  const startOfMonth = new Date();
  startOfMonth.setUTCDate(1);
  startOfMonth.setUTCHours(0, 0, 0, 0);

  const runCount = await prisma.researchRun.count({
    where: { workspaceId, startedAt: { gte: startOfMonth } },
  });
  if (runCount >= FREE_TIER_LIMITS.maxResearchRunsPerMonth) {
    throw new ForbiddenException(
      `Free plan is limited to ${FREE_TIER_LIMITS.maxResearchRunsPerMonth} research runs per month — upgrade to Pro for unlimited runs.`,
    );
  }
}
