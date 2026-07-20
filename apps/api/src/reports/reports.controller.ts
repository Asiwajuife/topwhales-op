import { Controller, Get, UseGuards } from "@nestjs/common";
import { PrismaService } from "@topwhales-op/core";
import { JwtAuthGuard } from "@/auth/guards/jwt-auth.guard";
import { CurrentUser, AuthUser } from "@/auth/decorators/current-user.decorator";

@UseGuards(JwtAuthGuard)
@Controller("reports")
export class ReportsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get("weekly")
  async weekly(@CurrentUser() user: AuthUser) {
    const workspaceId = user.workspaceId;
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const [newOpportunitiesCount, topOpportunities, runs] = await Promise.all([
      this.prisma.opportunity.count({ where: { workspaceId, deletedAt: null, createdAt: { gte: since } } }),
      this.prisma.opportunity.findMany({
        where: { workspaceId, deletedAt: null, createdAt: { gte: since } },
        include: { score: true },
        orderBy: { score: { totalScore: "desc" } },
        take: 5,
      }),
      this.prisma.researchRun.findMany({
        where: { workspaceId, deletedAt: null, startedAt: { gte: since } },
        include: { _count: { select: { signals: true } } },
        orderBy: { startedAt: "desc" },
      }),
    ]);

    return { since, newOpportunitiesCount, topOpportunities, runs };
  }
}
