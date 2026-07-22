import { Injectable, UnauthorizedException } from "@nestjs/common";
import { PassportStrategy } from "@nestjs/passport";
import { ExtractJwt, Strategy } from "passport-jwt";
import { PrismaService } from "@topwhales-op/core";

export interface JwtPayload {
  sub: string;
  workspaceId: string;
  email: string;
  /** Present only on special-purpose tokens (e.g. password reset) — never a general access token. */
  purpose?: string;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly prisma: PrismaService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: process.env.JWT_SECRET ?? "dev-secret-change-me",
    });
  }

  /**
   * Re-checks membership on every request rather than trusting the token's workspaceId at face
   * value: a token issued before a member was removed (or before a workspace was somehow
   * reassigned) must stop working on its very next request, not just at its 30-day expiry.
   * Role is likewise always read fresh from the membership row, never from the token.
   */
  async validate(payload: JwtPayload) {
    if (payload.purpose) {
      // A special-purpose token (signed with the same secret) must never authenticate as a user.
      throw new UnauthorizedException("Invalid token");
    }

    const membership = await this.prisma.workspaceMembership.findUnique({ where: { userId: payload.sub } });
    if (!membership || membership.workspaceId !== payload.workspaceId) {
      throw new UnauthorizedException("Invalid token");
    }

    return { userId: payload.sub, workspaceId: membership.workspaceId, email: payload.email, role: membership.role };
  }
}
