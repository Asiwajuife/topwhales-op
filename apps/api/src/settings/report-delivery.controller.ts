import { Body, Controller, Get, Put, UseGuards } from "@nestjs/common";
import { IsBoolean, IsEmail } from "class-validator";
import { PrismaService } from "@topwhales-op/core";
import { JwtAuthGuard } from "@/auth/guards/jwt-auth.guard";
import { CurrentUser, AuthUser } from "@/auth/decorators/current-user.decorator";

class UpdateReportDeliveryDto {
  @IsEmail()
  email!: string;

  @IsBoolean()
  enabled!: boolean;
}

@UseGuards(JwtAuthGuard)
@Controller("settings/report-delivery")
export class ReportDeliveryController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async get(@CurrentUser() user: AuthUser) {
    const config = await this.prisma.reportDeliveryConfig.findUnique({ where: { workspaceId: user.workspaceId } });
    if (config) return { email: config.email, enabled: config.enabled, lastSentAt: config.lastSentAt };

    // No config yet — default the email field to the account's own email so the user just has to
    // flip "enabled" on, without forcing them to type their own address in first.
    return { email: user.email, enabled: false, lastSentAt: null };
  }

  @Put()
  async update(@Body() body: UpdateReportDeliveryDto, @CurrentUser() user: AuthUser) {
    const config = await this.prisma.reportDeliveryConfig.upsert({
      where: { workspaceId: user.workspaceId },
      create: { workspaceId: user.workspaceId, email: body.email, enabled: body.enabled },
      update: { email: body.email, enabled: body.enabled },
    });
    return { email: config.email, enabled: config.enabled, lastSentAt: config.lastSentAt };
  }
}
