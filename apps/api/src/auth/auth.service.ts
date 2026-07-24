import { BadRequestException, ConflictException, Injectable, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import * as bcrypt from "bcryptjs";
import { PrismaService, MailClient, SubscriptionService, assertSeatAvailable } from "@topwhales-op/core";
import { WORKSPACE_INVITE_PURPOSE, WorkspaceInvitePayload } from "@/workspace/workspace-invite.service";

const PASSWORD_RESET_PURPOSE = "password-reset";
const PASSWORD_RESET_EXPIRY = "1h";

interface PasswordResetPayload {
  sub: string;
  purpose: typeof PASSWORD_RESET_PURPOSE;
  v: number;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly mail: MailClient,
    private readonly subscriptions: SubscriptionService,
  ) {}

  async register(email: string, password: string, name: string) {
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) throw new ConflictException("Email already registered");

    // Without this check, someone with a pending invite could bypass it by registering directly,
    // ending up as the OWNER of a brand-new unrelated workspace instead of joining the one they
    // were actually invited to.
    const pendingInvite = await this.prisma.workspaceInvite.findFirst({ where: { email, status: "PENDING" } });
    if (pendingInvite) {
      throw new ConflictException("You've been invited to join a workspace — please use the invite link in your email instead");
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await this.prisma.user.create({ data: { email, passwordHash, name } });
    const workspace = await this.prisma.workspace.create({
      data: {
        name: `${name}'s Workspace`,
        memberships: { create: { userId: user.id, role: "OWNER" } },
      },
    });
    await this.prisma.researchSchedule.create({
      data: { workspaceId: workspace.id, cadence: "WEEKLY", enabled: true },
    });

    return this.buildToken(user.id, workspace.id, email);
  }

  async login(email: string, password: string) {
    const user = await this.prisma.user.findUnique({
      where: { email },
      include: { membership: true },
    });
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      throw new UnauthorizedException("Invalid credentials");
    }
    // A user whose membership was removed (e.g. taken off a workspace) has no
    // workspace to resolve into — same generic error as a bad password, so this
    // doesn't leak membership-removal status to whoever's attempting the login.
    if (!user.membership) {
      throw new UnauthorizedException("Invalid credentials");
    }
    return this.buildToken(user.id, user.membership.workspaceId, email);
  }

  /** Always resolves the same way whether or not the email is registered, to avoid leaking which emails have accounts. */
  async requestPasswordReset(email: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) return;

    const token = this.jwt.sign(
      { sub: user.id, purpose: PASSWORD_RESET_PURPOSE, v: user.passwordResetTokenVersion } satisfies PasswordResetPayload,
      { expiresIn: PASSWORD_RESET_EXPIRY },
    );
    const resetUrl = `${process.env.WEB_ORIGIN ?? "http://localhost:3000"}/auth/reset-password?token=${token}`;

    await this.mail.send({
      to: email,
      subject: "Reset your Topwhales OP password",
      html: `
        <p>Someone requested a password reset for your Topwhales OP account.</p>
        <p><a href="${resetUrl}">Click here to set a new password</a>. This link expires in 1 hour.</p>
        <p>If you didn't request this, you can safely ignore this email.</p>
      `,
    });
  }

  async resetPassword(token: string, newPassword: string): Promise<void> {
    let payload: PasswordResetPayload;
    try {
      payload = this.jwt.verify(token);
    } catch {
      throw new UnauthorizedException("Invalid or expired reset link");
    }
    if (payload.purpose !== PASSWORD_RESET_PURPOSE) {
      throw new UnauthorizedException("Invalid or expired reset link");
    }

    const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user || user.passwordResetTokenVersion !== payload.v) {
      // Version mismatch means the link was already used, or a newer reset was requested since.
      throw new UnauthorizedException("Invalid or expired reset link");
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash, passwordResetTokenVersion: { increment: 1 } },
    });
  }

  /** Verifies an invite token, creates the invitee's account + MEMBER membership, and marks the
   *  invite ACCEPTED. Mirrors register() in shape (returns a signed access token) but joins an
   *  existing workspace instead of creating a new one. */
  async acceptInvite(token: string, name: string, password: string) {
    let payload: WorkspaceInvitePayload;
    try {
      payload = this.jwt.verify(token);
    } catch {
      throw new UnauthorizedException("Invalid or expired invite link");
    }
    if (payload.purpose !== WORKSPACE_INVITE_PURPOSE) {
      throw new UnauthorizedException("Invalid or expired invite link");
    }

    const invite = await this.prisma.workspaceInvite.findUnique({ where: { id: payload.sub } });
    if (!invite || invite.status !== "PENDING") {
      throw new UnauthorizedException("Invalid or expired invite link");
    }

    const existingUser = await this.prisma.user.findUnique({ where: { email: invite.email } });
    if (existingUser) {
      throw new BadRequestException("This email is already associated with an account");
    }

    // Defensive: multiple invites can be pending at once, so re-check the seat cap at accept
    // time too, not just when each invite was created.
    await assertSeatAvailable(this.prisma, this.subscriptions, invite.workspaceId);

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await this.prisma.user.create({
      data: {
        email: invite.email,
        name,
        passwordHash,
        membership: { create: { workspaceId: invite.workspaceId, role: "MEMBER" } },
      },
    });
    await this.prisma.workspaceInvite.update({
      where: { id: invite.id },
      data: { status: "ACCEPTED", acceptedAt: new Date() },
    });

    return this.buildToken(user.id, invite.workspaceId, user.email);
  }

  private buildToken(userId: string, workspaceId: string, email: string) {
    const accessToken = this.jwt.sign({ sub: userId, workspaceId, email });
    return { accessToken, userId, workspaceId };
  }
}
