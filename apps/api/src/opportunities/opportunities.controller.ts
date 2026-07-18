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
  async list(
    @CurrentUser() user: AuthUser,
    @Query("status") status?: OpportunityStatus,
    @Query("cursor") cursor?: string,
  ) {
    const take = 20;
    const items = await this.prisma.opportunity.findMany({
      where: {
        workspaceId: user.workspaceId,
        ...(status ? { status } : { status: { not: "NOT_INTERESTED" } }),
      },
      include: { score: true, servicePackage: true, signal: true, company: true, roadmap: { select: { id: true } } },
      orderBy: [{ score: { totalScore: "desc" } }, { id: "desc" }],
      take: take + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    const hasMore = items.length > take;
    const page = hasMore ? items.slice(0, take) : items;
    return { items: page, nextCursor: hasMore ? page[page.length - 1].id : null };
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
    return this.prisma.opportunity.update({ where: { id }, data: { status } });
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
