import { ForbiddenException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { SubscriptionService } from "./subscription.service";
import { FREE_TIER_LIMITS } from "./free-tier-limits";
import { assertCanRunResearch, assertSeatAvailable } from "./usage-limits";

describe("assertSeatAvailable", () => {
  let prisma: { workspaceMembership: { count: jest.Mock } };
  let subscriptions: jest.Mocked<Pick<SubscriptionService, "isPro">>;

  beforeEach(() => {
    prisma = { workspaceMembership: { count: jest.fn() } };
    subscriptions = { isPro: jest.fn() };
  });

  it("passes when under the Free-tier seat limit", async () => {
    subscriptions.isPro.mockResolvedValue(false);
    prisma.workspaceMembership.count.mockResolvedValue(FREE_TIER_LIMITS.maxSeats - 1);

    await expect(
      assertSeatAvailable(prisma as unknown as PrismaService, subscriptions as unknown as SubscriptionService, "ws-1"),
    ).resolves.toBeUndefined();
  });

  it("throws at the Free-tier seat limit", async () => {
    subscriptions.isPro.mockResolvedValue(false);
    prisma.workspaceMembership.count.mockResolvedValue(FREE_TIER_LIMITS.maxSeats);

    await expect(
      assertSeatAvailable(prisma as unknown as PrismaService, subscriptions as unknown as SubscriptionService, "ws-1"),
    ).rejects.toThrow(ForbiddenException);
  });

  it("never throws for a Pro workspace, regardless of seat count", async () => {
    subscriptions.isPro.mockResolvedValue(true);
    prisma.workspaceMembership.count.mockResolvedValue(FREE_TIER_LIMITS.maxSeats + 50);

    await expect(
      assertSeatAvailable(prisma as unknown as PrismaService, subscriptions as unknown as SubscriptionService, "ws-1"),
    ).resolves.toBeUndefined();
  });
});

describe("assertCanRunResearch", () => {
  let prisma: { researchRun: { count: jest.Mock } };
  let subscriptions: jest.Mocked<Pick<SubscriptionService, "isPro">>;

  beforeEach(() => {
    prisma = { researchRun: { count: jest.fn() } };
    subscriptions = { isPro: jest.fn() };
  });

  it("passes when under the Free-tier monthly run limit", async () => {
    subscriptions.isPro.mockResolvedValue(false);
    prisma.researchRun.count.mockResolvedValue(FREE_TIER_LIMITS.maxResearchRunsPerMonth - 1);

    await expect(
      assertCanRunResearch(prisma as unknown as PrismaService, subscriptions as unknown as SubscriptionService, "ws-1"),
    ).resolves.toBeUndefined();
  });

  it("throws at the Free-tier monthly run limit", async () => {
    subscriptions.isPro.mockResolvedValue(false);
    prisma.researchRun.count.mockResolvedValue(FREE_TIER_LIMITS.maxResearchRunsPerMonth);

    await expect(
      assertCanRunResearch(prisma as unknown as PrismaService, subscriptions as unknown as SubscriptionService, "ws-1"),
    ).rejects.toThrow(ForbiddenException);
  });

  it("never throws for a Pro workspace, regardless of run count", async () => {
    subscriptions.isPro.mockResolvedValue(true);
    prisma.researchRun.count.mockResolvedValue(FREE_TIER_LIMITS.maxResearchRunsPerMonth + 100);

    await expect(
      assertCanRunResearch(prisma as unknown as PrismaService, subscriptions as unknown as SubscriptionService, "ws-1"),
    ).resolves.toBeUndefined();
  });

  it("only counts runs from the current calendar month", async () => {
    subscriptions.isPro.mockResolvedValue(false);
    prisma.researchRun.count.mockResolvedValue(0);

    await assertCanRunResearch(prisma as unknown as PrismaService, subscriptions as unknown as SubscriptionService, "ws-1");

    const args = prisma.researchRun.count.mock.calls[0][0];
    expect(args.where.workspaceId).toBe("ws-1");
    expect(args.where.startedAt.gte.getUTCDate()).toBe(1);
    expect(args.where.startedAt.gte.getUTCHours()).toBe(0);
  });
});
