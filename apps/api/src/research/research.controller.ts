import { Controller, Delete, Get, Inject, NotFoundException, Param, Post, UseGuards } from "@nestjs/common";
import { Queue } from "bullmq";
import { PrismaService } from "@topwhales-op/core";
import { JwtAuthGuard } from "@/auth/guards/jwt-auth.guard";
import { CurrentUser, AuthUser } from "@/auth/decorators/current-user.decorator";
import { RESEARCH_QUEUE } from "@/queue/research-queue.module";

@UseGuards(JwtAuthGuard)
@Controller("research")
export class ResearchController {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(RESEARCH_QUEUE) private readonly queue: Queue,
  ) {}

  @Post("run")
  async runNow(@CurrentUser() user: AuthUser) {
    await this.queue.add("run-research", { workspaceId: user.workspaceId, trigger: "MANUAL" });
    return { message: "Research run queued" };
  }

  @Get("runs")
  async listRuns(@CurrentUser() user: AuthUser) {
    return this.prisma.researchRun.findMany({
      where: { workspaceId: user.workspaceId },
      orderBy: { startedAt: "desc" },
      take: 20,
      include: { _count: { select: { signals: true } } },
    });
  }

  @Get("runs/:id")
  async getRun(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    const run = await this.prisma.researchRun.findFirst({
      where: { id, workspaceId: user.workspaceId },
      include: { agentLogs: true, signals: { include: { opportunity: true } } },
    });
    if (!run) return null;

    const totalInputTokens = run.agentLogs.reduce((sum, log) => sum + (log.inputTokens ?? 0), 0);
    const totalOutputTokens = run.agentLogs.reduce((sum, log) => sum + (log.outputTokens ?? 0), 0);
    const totalCostUsd = run.agentLogs.reduce((sum, log) => sum + (log.estimatedCostUsd ?? 0), 0);

    return { ...run, totalInputTokens, totalOutputTokens, totalCostUsd };
  }

  @Get("costs")
  async getCosts(@CurrentUser() user: AuthUser) {
    const totals = await this.prisma.agentLog.aggregate({
      where: { researchRun: { workspaceId: user.workspaceId } },
      _sum: { inputTokens: true, outputTokens: true, estimatedCostUsd: true },
    });
    return {
      totalInputTokens: totals._sum.inputTokens ?? 0,
      totalOutputTokens: totals._sum.outputTokens ?? 0,
      totalCostUsd: totals._sum.estimatedCostUsd ?? 0,
    };
  }

  @Delete("runs/:id")
  async deleteRun(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    const existing = await this.prisma.researchRun.findFirst({ where: { id, workspaceId: user.workspaceId } });
    if (!existing) throw new NotFoundException();
    await this.prisma.researchRun.delete({ where: { id } });
    return { message: "Research run deleted" };
  }
}
