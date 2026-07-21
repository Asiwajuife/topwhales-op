import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

export interface WeeklyReportData {
  since: Date;
  newOpportunitiesCount: number;
  topOpportunities: Array<{
    id: string;
    problemSummary: string;
    score: { totalScore: number } | null;
  }>;
  runs: Array<{
    id: string;
    trigger: string;
    status: string;
    targetCompany: string | null;
    startedAt: Date;
    _count: { signals: number };
  }>;
}

/** Builds the weekly digest data — shared by the pull-based /reports/weekly endpoint and the push-based email delivery. */
@Injectable()
export class WeeklyReportService {
  constructor(private readonly prisma: PrismaService) {}

  async build(workspaceId: string): Promise<WeeklyReportData> {
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const [newOpportunitiesCount, topOpportunities, runs] = await Promise.all([
      this.prisma.opportunity.count({ where: { workspaceId, createdAt: { gte: since } } }),
      this.prisma.opportunity.findMany({
        where: { workspaceId, createdAt: { gte: since } },
        include: { score: true },
        orderBy: { score: { totalScore: "desc" } },
        take: 5,
      }),
      this.prisma.researchRun.findMany({
        where: { workspaceId, startedAt: { gte: since } },
        include: { _count: { select: { signals: true } } },
        orderBy: { startedAt: "desc" },
      }),
    ]);

    return { since, newOpportunitiesCount, topOpportunities, runs };
  }
}
