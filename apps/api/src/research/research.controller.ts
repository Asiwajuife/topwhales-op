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
      where: { workspaceId: user.workspaceId, deletedAt: null },
      orderBy: { startedAt: "desc" },
      take: 20,
      include: { _count: { select: { signals: true } } },
    });
  }

  @Get("runs/:id")
  async getRun(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.prisma.researchRun.findFirst({
      where: { id, workspaceId: user.workspaceId, deletedAt: null },
      include: { agentLogs: true, signals: { include: { opportunity: true } } },
    });
  }

  @Delete("runs/:id")
  async deleteRun(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    const existing = await this.prisma.researchRun.findFirst({
      where: { id, workspaceId: user.workspaceId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException();
    await this.prisma.researchRun.update({ where: { id }, data: { deletedAt: new Date() } });
    return { message: "Research run deleted", id };
  }

  @Post("runs/:id/restore")
  async restoreRun(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    const existing = await this.prisma.researchRun.findFirst({ where: { id, workspaceId: user.workspaceId } });
    if (!existing) throw new NotFoundException();
    await this.prisma.researchRun.update({ where: { id }, data: { deletedAt: null } });
    return { message: "Research run restored" };
  }
}
