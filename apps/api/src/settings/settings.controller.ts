import { Body, Controller, Get, Put, UseGuards } from "@nestjs/common";
import { PrismaService } from "@topwhales-op/core";
import { JwtAuthGuard } from "@/auth/guards/jwt-auth.guard";
import { CurrentUser, AuthUser } from "@/auth/decorators/current-user.decorator";
import { ScheduleCadence } from "@prisma/client";

@UseGuards(JwtAuthGuard)
@Controller("settings/schedule")
export class SettingsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async get(@CurrentUser() user: AuthUser) {
    return this.prisma.researchSchedule.findUnique({ where: { workspaceId: user.workspaceId } });
  }

  @Put()
  async update(
    @Body("cadence") cadence: ScheduleCadence,
    @Body("enabled") enabled: boolean,
    @CurrentUser() user: AuthUser,
  ) {
    return this.prisma.researchSchedule.update({
      where: { workspaceId: user.workspaceId },
      data: { cadence, enabled },
    });
  }
}
