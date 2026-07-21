import { Body, Controller, Get, Put, UseGuards } from "@nestjs/common";
import { IsString, IsUrl, ValidateIf } from "class-validator";
import { PrismaService } from "@topwhales-op/core";
import { JwtAuthGuard } from "@/auth/guards/jwt-auth.guard";
import { CurrentUser, AuthUser } from "@/auth/decorators/current-user.decorator";

class UpdateOpportunityWebhookDto {
  @IsString()
  @ValidateIf((o) => o.opportunityWebhookUrl !== "")
  @IsUrl({ require_protocol: true })
  opportunityWebhookUrl!: string;
}

@UseGuards(JwtAuthGuard)
@Controller("settings/opportunity-webhook")
export class OpportunityWebhookController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async get(@CurrentUser() user: AuthUser) {
    const workspace = await this.prisma.workspace.findUnique({ where: { id: user.workspaceId } });
    return { opportunityWebhookUrl: workspace?.opportunityWebhookUrl ?? null };
  }

  @Put()
  async update(@Body() body: UpdateOpportunityWebhookDto, @CurrentUser() user: AuthUser) {
    const workspace = await this.prisma.workspace.update({
      where: { id: user.workspaceId },
      data: { opportunityWebhookUrl: body.opportunityWebhookUrl || null },
    });
    return { opportunityWebhookUrl: workspace.opportunityWebhookUrl };
  }
}
