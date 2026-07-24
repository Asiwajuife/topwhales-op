import { Body, Controller, Get, Inject, Param, Post, UseGuards } from "@nestjs/common";
import { Queue } from "bullmq";
import { PrismaService, SubscriptionService, assertCanRunResearch } from "@topwhales-op/core";
import { JwtAuthGuard } from "@/auth/guards/jwt-auth.guard";
import { CurrentUser, AuthUser } from "@/auth/decorators/current-user.decorator";
import { RESEARCH_QUEUE } from "@/queue/research-queue.module";

@UseGuards(JwtAuthGuard)
@Controller("companies")
export class CompaniesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly subscriptions: SubscriptionService,
    @Inject(RESEARCH_QUEUE) private readonly queue: Queue,
  ) {}

  @Post("analyze")
  async analyze(@Body("name") name: string, @CurrentUser() user: AuthUser) {
    await assertCanRunResearch(this.prisma, this.subscriptions, user.workspaceId);
    await this.queue.add("run-research", {
      workspaceId: user.workspaceId,
      trigger: "COMPANY_ANALYSIS",
      targetCompany: name,
    });
    return { message: `Analysis queued for ${name}` };
  }

  @Get()
  async list(@CurrentUser() user: AuthUser) {
    return this.prisma.company.findMany({
      where: { workspaceId: user.workspaceId },
      orderBy: { createdAt: "desc" },
    });
  }

  @Get(":id")
  async detail(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.prisma.company.findFirst({
      where: { id, workspaceId: user.workspaceId },
      include: { opportunities: { include: { score: true, servicePackage: true } } },
    });
  }
}
