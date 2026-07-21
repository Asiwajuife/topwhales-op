import { Body, Controller, Get, Put, UseGuards } from "@nestjs/common";
import { IsBoolean, IsEmail, IsInt, IsUrl, Max, Min, ValidateIf } from "class-validator";
import { PrismaService } from "@topwhales-op/core";
import { JwtAuthGuard } from "@/auth/guards/jwt-auth.guard";
import { CurrentUser, AuthUser } from "@/auth/decorators/current-user.decorator";

class UpdateScoreAlertConfigDto {
  @IsInt()
  @Min(0)
  @Max(100)
  scoreThreshold!: number;

  @IsBoolean()
  webhookEnabled!: boolean;

  @ValidateIf((o) => o.webhookEnabled)
  @IsUrl({ require_protocol: true })
  webhookUrl?: string;

  @IsBoolean()
  emailEnabled!: boolean;

  @ValidateIf((o) => o.emailEnabled)
  @IsEmail()
  email?: string;
}

@UseGuards(JwtAuthGuard)
@Controller("settings/score-alerts")
export class ScoreAlertConfigController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async get(@CurrentUser() user: AuthUser) {
    const config = await this.prisma.scoreAlertConfig.findUnique({ where: { workspaceId: user.workspaceId } });
    if (config) return config;
    return {
      scoreThreshold: 80,
      webhookEnabled: false,
      webhookUrl: null,
      emailEnabled: false,
      email: user.email,
    };
  }

  @Put()
  async update(@Body() body: UpdateScoreAlertConfigDto, @CurrentUser() user: AuthUser) {
    return this.prisma.scoreAlertConfig.upsert({
      where: { workspaceId: user.workspaceId },
      create: { workspaceId: user.workspaceId, ...body },
      update: { ...body },
    });
  }
}
