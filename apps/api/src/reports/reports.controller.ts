import { Controller, Get, UseGuards } from "@nestjs/common";
import { WeeklyReportService } from "@topwhales-op/core";
import { JwtAuthGuard } from "@/auth/guards/jwt-auth.guard";
import { CurrentUser, AuthUser } from "@/auth/decorators/current-user.decorator";

@UseGuards(JwtAuthGuard)
@Controller("reports")
export class ReportsController {
  constructor(private readonly weeklyReportService: WeeklyReportService) {}

  @Get("weekly")
  async weekly(@CurrentUser() user: AuthUser) {
    return this.weeklyReportService.build(user.workspaceId);
  }
}
