import { Controller, Delete, Get, Inject, NotFoundException, Param, Post, UseGuards } from "@nestjs/common";
import { Throttle, ThrottlerGuard } from "@nestjs/throttler";
import { Queue } from "bullmq";
import { PrismaService, SubscriptionService, assertCanRunResearch } from "@topwhales-op/core";
import { JwtAuthGuard } from "@/auth/guards/jwt-auth.guard";
import { CurrentUser, AuthUser } from "@/auth/decorators/current-user.decorator";
import { RESEARCH_QUEUE } from "@/queue/research-queue.module";

// Per-IP limit — this kicks off a whole signal-collection + LLM pipeline, so it's throttled
// much tighter than a normal read endpoint.
const RUN_NOW_THROTTLE = { default: { limit: 3, ttl: 5 * 60_000 } }; // 3 / 5 min

@UseGuards(JwtAuthGuard)
@Controller("research")
export class ResearchController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly subscriptions: SubscriptionService,
    @Inject(RESEARCH_QUEUE) private readonly queue: Queue,
  ) {}

  @UseGuards(ThrottlerGuard)
  @Throttle(RUN_NOW_THROTTLE)
  @Post("run")
  async runNow(@CurrentUser() user: AuthUser) {
    await assertCanRunResearch(this.prisma, this.subscriptions, user.workspaceId);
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
    return this.prisma.researchRun.findFirst({
      where: { id, workspaceId: user.workspaceId },
      include: { agentLogs: true, signals: { include: { opportunity: true } } },
    });
  }

  @Delete("runs/:id")
  async deleteRun(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    const existing = await this.prisma.researchRun.findFirst({ where: { id, workspaceId: user.workspaceId } });
    if (!existing) throw new NotFoundException();
    await this.prisma.researchRun.delete({ where: { id } });
    return { message: "Research run deleted" };
  }
}
