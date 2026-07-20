import { ConflictException, Injectable, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import * as bcrypt from "bcryptjs";
import { PrismaService, MailClient } from "@topwhales-op/core";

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
  ) {}

  async register(email: string, password: string, name: string) {
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) throw new ConflictException("Email already registered");

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await this.prisma.user.create({ data: { email, passwordHash, name } });
    const workspace = await this.prisma.workspace.create({
      data: { name: `${name}'s Workspace`, ownerId: user.id },
    });
    await this.prisma.researchSchedule.create({
      data: { workspaceId: workspace.id, cadence: "WEEKLY", enabled: true },
    });

    return this.buildToken(user.id, workspace.id, email);
  }

  async login(email: string, password: string) {
    const user = await this.prisma.user.findUnique({
      where: { email },
      include: { workspace: true },
    });
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      throw new UnauthorizedException("Invalid credentials");
    }
    return this.buildToken(user.id, user.workspace!.id, email);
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

  private buildToken(userId: string, workspaceId: string, email: string) {
    const accessToken = this.jwt.sign({ sub: userId, workspaceId, email });
    return { accessToken, userId, workspaceId };
  }
}
