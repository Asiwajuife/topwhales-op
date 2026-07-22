import { BadRequestException, Controller, Delete, ForbiddenException, Get, NotFoundException, Param, UseGuards } from "@nestjs/common";
import { PrismaService } from "@topwhales-op/core";
import { JwtAuthGuard } from "@/auth/guards/jwt-auth.guard";
import { CurrentUser, AuthUser } from "@/auth/decorators/current-user.decorator";

@UseGuards(JwtAuthGuard)
@Controller("workspace/members")
export class WorkspaceMembersController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async list(@CurrentUser() user: AuthUser) {
    const memberships = await this.prisma.workspaceMembership.findMany({
      where: { workspaceId: user.workspaceId },
      include: { user: { select: { id: true, name: true, email: true } } },
      orderBy: { createdAt: "asc" },
    });
    return memberships.map((m) => ({
      userId: m.user.id,
      name: m.user.name,
      email: m.user.email,
      role: m.role,
      joinedAt: m.createdAt,
      isYou: m.user.id === user.userId,
    }));
  }

  @Delete(":userId")
  async remove(@Param("userId") userId: string, @CurrentUser() user: AuthUser) {
    if (user.role !== "OWNER") {
      throw new ForbiddenException("Only the workspace owner can remove members");
    }

    const membership = await this.prisma.workspaceMembership.findFirst({
      where: { userId, workspaceId: user.workspaceId },
    });
    if (!membership) throw new NotFoundException();
    if (membership.role === "OWNER") {
      throw new BadRequestException("The workspace owner can't be removed");
    }

    await this.prisma.workspaceMembership.delete({ where: { userId } });
    return { message: "Member removed" };
  }
}
