import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { OpportunityWebhookService, PrismaService } from "@topwhales-op/core";
import { JwtAuthGuard } from "@/auth/guards/jwt-auth.guard";
import { CurrentUser, AuthUser } from "@/auth/decorators/current-user.decorator";
import { OpportunityStatus } from "@prisma/client";

@UseGuards(JwtAuthGuard)
@Controller("opportunities")
export class OpportunitiesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly opportunityWebhook: OpportunityWebhookService,
  ) {}

  @Get()
  async list(@CurrentUser() user: AuthUser, @Query("status") status?: OpportunityStatus) {
    return this.prisma.opportunity.findMany({
      where: {
        workspaceId: user.workspaceId,
        ...(status ? { status } : { status: { not: "NOT_INTERESTED" } }),
      },
      include: { score: true, servicePackage: true, signal: true, company: true, roadmap: { select: { id: true } } },
      orderBy: { score: { totalScore: "desc" } },
      take: 20,
    });
  }

  @Get(":id")
  async detail(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.prisma.opportunity.findFirst({
      where: { id, workspaceId: user.workspaceId },
      include: { score: true, servicePackage: true, signal: true, company: true, roadmap: { select: { id: true } } },
    });
  }

  @Patch(":id")
  async updateStatus(
    @Param("id") id: string,
    @Body("status") status: OpportunityStatus,
    @CurrentUser() user: AuthUser,
  ) {
    const existing = await this.prisma.opportunity.findFirst({ where: { id, workspaceId: user.workspaceId } });
    if (!existing) return null;

    const updated = await this.prisma.opportunity.update({
      where: { id },
      data: { status },
      include: { ...OpportunityWebhookService.include, roadmap: { select: { id: true } } },
    });

    if (status === "INTERESTED") {
      await this.opportunityWebhook.notifyInterested(user.workspaceId, updated);
    }

    return updated;
  }

  @Delete("all")
  async deleteAll(@CurrentUser() user: AuthUser) {
    const { count } = await this.prisma.opportunity.deleteMany({ where: { workspaceId: user.workspaceId } });
    return { message: `${count} opportunities deleted`, count };
  }

  @Post("bulk-delete")
  async bulkDelete(@Body("ids") ids: string[], @CurrentUser() user: AuthUser) {
    const { count } = await this.prisma.opportunity.deleteMany({
      where: { id: { in: ids ?? [] }, workspaceId: user.workspaceId },
    });
    return { message: `${count} opportunities deleted`, count };
  }

  @Delete(":id")
  async delete(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    const existing = await this.prisma.opportunity.findFirst({ where: { id, workspaceId: user.workspaceId } });
    if (!existing) return null;
    await this.prisma.opportunity.delete({ where: { id } });
    return { message: "Opportunity deleted" };
  }
}
