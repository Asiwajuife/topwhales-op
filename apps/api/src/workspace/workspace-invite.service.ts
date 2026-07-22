import { BadRequestException, Injectable } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { MailClient, PrismaService } from "@topwhales-op/core";

export const WORKSPACE_INVITE_PURPOSE = "workspace-invite";
const WORKSPACE_INVITE_EXPIRY = "7d";

export interface WorkspaceInvitePayload {
  sub: string; // WorkspaceInvite id
  purpose: typeof WORKSPACE_INVITE_PURPOSE;
}

/** Creates and lists pending invites. Accepting an invite (verifying the token, creating the
 *  account + membership) lives in AuthService, alongside register/login — see its acceptInvite. */
@Injectable()
export class WorkspaceInviteService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailClient,
    private readonly jwt: JwtService,
  ) {}

  async createInvite(workspaceId: string, email: string, invitedByUserId: string) {
    const existingUser = await this.prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      throw new BadRequestException("This email is already associated with an account");
    }

    let invite = await this.prisma.workspaceInvite.findFirst({
      where: { workspaceId, email, status: "PENDING" },
    });
    if (!invite) {
      invite = await this.prisma.workspaceInvite.create({
        data: { workspaceId, email, invitedByUserId },
      });
    }

    const workspace = await this.prisma.workspace.findUnique({ where: { id: workspaceId } });

    const token = this.jwt.sign(
      { sub: invite.id, purpose: WORKSPACE_INVITE_PURPOSE } satisfies WorkspaceInvitePayload,
      { expiresIn: WORKSPACE_INVITE_EXPIRY },
    );
    const acceptUrl = `${process.env.WEB_ORIGIN ?? "http://localhost:3000"}/auth/accept-invite?token=${token}`;

    await this.mail.send({
      to: email,
      subject: `You've been invited to join ${workspace?.name ?? "a workspace"} on Topwhales OP`,
      html: `
        <p>You've been invited to join <strong>${workspace?.name ?? "a workspace"}</strong> on Topwhales OP.</p>
        <p><a href="${acceptUrl}">Click here to accept the invite</a> and create your account. This link expires in 7 days.</p>
        <p>If you weren't expecting this, you can safely ignore this email.</p>
      `,
    });

    return invite;
  }

  async listPendingInvites(workspaceId: string) {
    return this.prisma.workspaceInvite.findMany({
      where: { workspaceId, status: "PENDING" },
      orderBy: { createdAt: "desc" },
    });
  }
}
