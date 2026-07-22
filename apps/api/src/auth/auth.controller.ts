import { Body, Controller, Post, UseGuards } from "@nestjs/common";
import { Throttle, ThrottlerGuard } from "@nestjs/throttler";
import { AuthService } from "./auth.service";
import { AcceptInviteDto, LoginDto, RegisterDto, RequestPasswordResetDto, ResetPasswordDto } from "./dto/auth.dto";

// Per-IP limits — reasonable headroom for legitimate use, tight enough to blunt brute-force/spam.
const REGISTER_THROTTLE = { default: { limit: 5, ttl: 10 * 60_000 } }; // 5 / 10 min
const LOGIN_THROTTLE = { default: { limit: 5, ttl: 60_000 } }; // 5 / min
const PASSWORD_RESET_THROTTLE = { default: { limit: 5, ttl: 10 * 60_000 } }; // 5 / 10 min
const ACCEPT_INVITE_THROTTLE = { default: { limit: 5, ttl: 10 * 60_000 } }; // 5 / 10 min

@UseGuards(ThrottlerGuard)
@Controller("auth")
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Throttle(REGISTER_THROTTLE)
  @Post("register")
  register(@Body() dto: RegisterDto) {
    return this.authService.register(dto.email, dto.password, dto.name);
  }

  @Throttle(LOGIN_THROTTLE)
  @Post("login")
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto.email, dto.password);
  }

  @Throttle(PASSWORD_RESET_THROTTLE)
  @Post("request-password-reset")
  async requestPasswordReset(@Body() dto: RequestPasswordResetDto) {
    await this.authService.requestPasswordReset(dto.email);
    return { message: "If that email is registered, a reset link has been sent." };
  }

  @Throttle(PASSWORD_RESET_THROTTLE)
  @Post("reset-password")
  async resetPassword(@Body() dto: ResetPasswordDto) {
    await this.authService.resetPassword(dto.token, dto.newPassword);
    return { message: "Password updated. You can now log in." };
  }

  @Throttle(ACCEPT_INVITE_THROTTLE)
  @Post("accept-invite")
  acceptInvite(@Body() dto: AcceptInviteDto) {
    return this.authService.acceptInvite(dto.token, dto.name, dto.password);
  }
}
