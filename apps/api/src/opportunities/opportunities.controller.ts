import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { PrismaService } from "@topwhales-op/core";
import { JwtAuthGuard } from "@/auth/guards/jwt-auth.guard";
import { CurrentUser, AuthUser } from "@/auth/decorators/current-user.decorator";
import { OpportunityStatus } from "@prisma/client";

@UseGuards(JwtAuthGuard)
@Controller("opportunities")
export class OpportunitiesController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async list(@CurrentUser() user: AuthUser, @Query("status") status?: OpportunityStatus) {
    return this.prisma.opportunity.findMany({
      where: {
        workspaceId: user.workspaceId,
        deletedAt: null,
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
      where: { id, workspaceId: user.workspaceId, deletedAt: null },
      include: { score: true, servicePackage: true, signal: true, company: true, roadmap: { select: { id: true } } },
    });
  }

  @Patch(":id")
  async updateStatus(
    @Param("id") id: string,
    @Body("status") status: OpportunityStatus,
    @CurrentUser() user: AuthUser,
  ) {
    const existing = await this.prisma.opportunity.findFirst({
      where: { id, workspaceId: user.workspaceId, deletedAt: null },
    });
    if (!existing) return null;
    return this.prisma.opportunity.update({ where: { id }, data: { status } });
  }

  @Delete("all")
  async deleteAll(@CurrentUser() user: AuthUser) {
    const toDelete = await this.prisma.opportunity.findMany({
      where: { workspaceId: user.workspaceId, deletedAt: null },
      select: { id: true },
    });
    const ids = toDelete.map((o) => o.id);
    await this.prisma.opportunity.updateMany({ where: { id: { in: ids } }, data: { deletedAt: new Date() } });
    return { message: `${ids.length} opportunities deleted`, count: ids.length, ids };
  }

  @Post("bulk-delete")
  async bulkDelete(@Body("ids") ids: string[], @CurrentUser() user: AuthUser) {
    const toDelete = await this.prisma.opportunity.findMany({
      where: { id: { in: ids ?? [] }, workspaceId: user.workspaceId, deletedAt: null },
      select: { id: true },
    });
    const foundIds = toDelete.map((o) => o.id);
    await this.prisma.opportunity.updateMany({ where: { id: { in: foundIds } }, data: { deletedAt: new Date() } });
    return { message: `${foundIds.length} opportunities deleted`, count: foundIds.length, ids: foundIds };
  }

  @Post("restore")
  async restore(@Body("ids") ids: string[], @CurrentUser() user: AuthUser) {
    const { count } = await this.prisma.opportunity.updateMany({
      where: { id: { in: ids ?? [] }, workspaceId: user.workspaceId },
      data: { deletedAt: null },
    });
    return { message: `${count} opportunities restored`, count };
  }

  @Delete(":id")
  async delete(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    const existing = await this.prisma.opportunity.findFirst({
      where: { id, workspaceId: user.workspaceId, deletedAt: null },
    });
    if (!existing) return null;
    await this.prisma.opportunity.update({ where: { id }, data: { deletedAt: new Date() } });
    return { message: "Opportunity deleted", id };
  }
}
