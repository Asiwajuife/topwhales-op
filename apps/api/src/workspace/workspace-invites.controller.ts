import { Body, Controller, ForbiddenException, Get, Post, UseGuards } from "@nestjs/common";
import { Throttle, ThrottlerGuard } from "@nestjs/throttler";
import { PrismaService, SubscriptionService, assertSeatAvailable } from "@topwhales-op/core";
import { WorkspaceInviteService } from "./workspace-invite.service";
import { CreateInviteDto } from "./dto/workspace.dto";
import { JwtAuthGuard } from "@/auth/guards/jwt-auth.guard";
import { CurrentUser, AuthUser } from "@/auth/decorators/current-user.decorator";

// Per-IP — an owner-only endpoint, but still worth blunting as a mass-email vector.
const INVITE_THROTTLE = { default: { limit: 10, ttl: 10 * 60_000 } }; // 10 / 10 min

@UseGuards(JwtAuthGuard, ThrottlerGuard)
@Controller("workspace/invites")
export class WorkspaceInvitesController {
  constructor(
    private readonly invites: WorkspaceInviteService,
    private readonly prisma: PrismaService,
    private readonly subscriptions: SubscriptionService,
  ) {}

  @Get()
  async list(@CurrentUser() user: AuthUser) {
    if (user.role !== "OWNER") {
      throw new ForbiddenException("Only the workspace owner can view invites");
    }
    return this.invites.listPendingInvites(user.workspaceId);
  }

  @Throttle(INVITE_THROTTLE)
  @Post()
  async create(@Body() dto: CreateInviteDto, @CurrentUser() user: AuthUser) {
    if (user.role !== "OWNER") {
      throw new ForbiddenException("Only the workspace owner can invite teammates");
    }
    await assertSeatAvailable(this.prisma, this.subscriptions, user.workspaceId);
    const invite = await this.invites.createInvite(user.workspaceId, dto.email, user.userId);
    return { message: `Invite sent to ${dto.email}`, inviteId: invite.id };
  }
}
