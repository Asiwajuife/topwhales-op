import { Controller, Delete, Get, Inject, NotFoundException, Param, Post, Query, UseGuards } from "@nestjs/common";
import { Queue } from "bullmq";
import { PrismaService, paginateByCursor } from "@topwhales-op/core";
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
  async listRuns(@CurrentUser() user: AuthUser, @Query("cursor") cursor?: string) {
    return paginateByCursor(
      (args) =>
        this.prisma.researchRun.findMany({
          where: { workspaceId: user.workspaceId },
          orderBy: [{ startedAt: "desc" }, { id: "desc" }],
          include: { _count: { select: { signals: true } } },
          ...args,
        }),
      { cursor },
    );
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
