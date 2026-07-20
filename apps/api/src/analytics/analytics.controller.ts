import { Controller, Get, UseGuards } from "@nestjs/common";
import { PrismaService } from "@topwhales-op/core";
import { JwtAuthGuard } from "@/auth/guards/jwt-auth.guard";
import { CurrentUser, AuthUser } from "@/auth/decorators/current-user.decorator";

@UseGuards(JwtAuthGuard)
@Controller("analytics")
export class AnalyticsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get("summary")
  async summary(@CurrentUser() user: AuthUser) {
    const workspaceId = user.workspaceId;
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const [statusCounts, scoreAgg, interestedPackages, signals7d, signals30d] = await Promise.all([
      this.prisma.opportunity.groupBy({ by: ["status"], where: { workspaceId, deletedAt: null }, _count: true }),
      this.prisma.opportunityScore.aggregate({
        where: { opportunity: { workspaceId, deletedAt: null } },
        _avg: { totalScore: true },
        _max: { totalScore: true },
      }),
      this.prisma.servicePackage.findMany({
        where: { opportunity: { workspaceId, status: "INTERESTED", deletedAt: null } },
        select: { id: true, name: true, pricing: true, opportunityId: true },
      }),
      this.prisma.signal.count({
        where: { researchRun: { workspaceId, deletedAt: null }, capturedAt: { gte: sevenDaysAgo } },
      }),
      this.prisma.signal.count({
        where: { researchRun: { workspaceId, deletedAt: null }, capturedAt: { gte: thirtyDaysAgo } },
      }),
    ]);

    const funnel = { NEW: 0, INTERESTED: 0, NOT_INTERESTED: 0 };
    for (const row of statusCounts) {
      funnel[row.status as keyof typeof funnel] = row._count as unknown as number;
    }

    return {
      funnel,
      avgScore: Math.round(scoreAgg._avg.totalScore ?? 0),
      topScore: scoreAgg._max.totalScore ?? 0,
      interestedPackages,
      signals7d,
      signals30d,
    };
  }
}
