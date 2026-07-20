import { Injectable, UnauthorizedException } from "@nestjs/common";
import { PassportStrategy } from "@nestjs/passport";
import { ExtractJwt, Strategy } from "passport-jwt";

export interface JwtPayload {
  sub: string;
  workspaceId: string;
  email: string;
  /** Present only on special-purpose tokens (e.g. password reset) — never a general access token. */
  purpose?: string;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor() {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: process.env.JWT_SECRET ?? "dev-secret-change-me",
    });
  }

  async validate(payload: JwtPayload) {
    if (payload.purpose) {
      // A special-purpose token (signed with the same secret) must never authenticate as a user.
      throw new UnauthorizedException("Invalid token");
    }
    return { userId: payload.sub, workspaceId: payload.workspaceId, email: payload.email };
  }
}
