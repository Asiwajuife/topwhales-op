import { Body, Controller, Delete, Get, NotFoundException, Param, Patch, Post, Query, Res, UseGuards } from "@nestjs/common";
import type { Response } from "express";
import { OpportunityChatAgent, PrismaService } from "@topwhales-op/core";
import { JwtAuthGuard } from "@/auth/guards/jwt-auth.guard";
import { CurrentUser, AuthUser } from "@/auth/decorators/current-user.decorator";
import { OpportunityStatus } from "@prisma/client";
import { OpportunityChatDto } from "./dto/opportunity-chat.dto";

@UseGuards(JwtAuthGuard)
@Controller("opportunities")
export class OpportunitiesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly chatAgent: OpportunityChatAgent,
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

  /** Streams a plain-text response as it's generated. Conversation history is caller-supplied and
   *  scoped entirely to this request — nothing is persisted server-side. */
  @Post(":id/chat")
  async chat(@Param("id") id: string, @Body() dto: OpportunityChatDto, @CurrentUser() user: AuthUser, @Res() res: Response) {
    const opportunity = await this.prisma.opportunity.findFirst({
      where: { id, workspaceId: user.workspaceId },
      include: { score: true, servicePackage: true },
    });
    if (!opportunity) throw new NotFoundException();

    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache");

    try {
      for await (const chunk of this.chatAgent.answer(opportunity, dto.history, dto.question)) {
        res.write(chunk);
      }
    } catch {
      if (!res.headersSent) res.status(500);
      res.write("\n\n[The assistant hit a problem answering — please try again.]");
    }
    res.end();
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
