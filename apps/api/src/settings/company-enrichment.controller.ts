import { Body, Controller, Get, Put, UseGuards } from "@nestjs/common";
import { IsString } from "class-validator";
import { PrismaService } from "@topwhales-op/core";
import { JwtAuthGuard } from "@/auth/guards/jwt-auth.guard";
import { CurrentUser, AuthUser } from "@/auth/decorators/current-user.decorator";

class UpdateCompanyEnrichmentDto {
  @IsString()
  crunchbaseApiKey!: string;
}

/** The Crunchbase key is a credential, not a value to redisplay — GET only ever reports whether one is configured. */
@UseGuards(JwtAuthGuard)
@Controller("settings/company-enrichment")
export class CompanyEnrichmentController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async get(@CurrentUser() user: AuthUser) {
    const workspace = await this.prisma.workspace.findUnique({ where: { id: user.workspaceId } });
    return { configured: !!workspace?.crunchbaseApiKey };
  }

  @Put()
  async update(@Body() body: UpdateCompanyEnrichmentDto, @CurrentUser() user: AuthUser) {
    const workspace = await this.prisma.workspace.update({
      where: { id: user.workspaceId },
      data: { crunchbaseApiKey: body.crunchbaseApiKey || null },
    });
    return { configured: !!workspace.crunchbaseApiKey };
  }
}
