import { Body, Controller, Get, Put, UseGuards } from "@nestjs/common";
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsNumber, Max, Min } from "class-validator";
import { PrismaService } from "@topwhales-op/core";
import { JwtAuthGuard } from "@/auth/guards/jwt-auth.guard";
import { CurrentUser, AuthUser } from "@/auth/decorators/current-user.decorator";

const COMPLEXITY_LEVELS = ["low", "medium", "high"];

class UpdateWorkflowConfigDto {
  @IsBoolean()
  generateServicePackages!: boolean;

  @IsInt()
  @Min(0)
  @Max(100)
  minScoreThreshold!: number;

  @IsArray()
  @ArrayMaxSize(3)
  @IsIn(COMPLEXITY_LEVELS, { each: true })
  allowedComplexity!: string[];

  @IsNumber()
  @Min(0)
  @Max(1)
  duplicateSimilarityThreshold!: number;
}

const DEFAULTS = {
  generateServicePackages: true,
  minScoreThreshold: 0,
  allowedComplexity: COMPLEXITY_LEVELS,
  duplicateSimilarityThreshold: 0.6,
};

@UseGuards(JwtAuthGuard)
@Controller("settings/workflow")
export class WorkflowConfigController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async get(@CurrentUser() user: AuthUser) {
    const config = await this.prisma.workflowConfig.findUnique({ where: { workspaceId: user.workspaceId } });
    return config ?? DEFAULTS;
  }

  @Put()
  async update(@Body() body: UpdateWorkflowConfigDto, @CurrentUser() user: AuthUser) {
    return this.prisma.workflowConfig.upsert({
      where: { workspaceId: user.workspaceId },
      create: { workspaceId: user.workspaceId, ...body },
      update: { ...body },
    });
  }
}
