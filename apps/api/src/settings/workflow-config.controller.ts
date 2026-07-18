import { Body, Controller, Get, Put, UseGuards } from "@nestjs/common";
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsString, IsUrl, Max, MaxLength, Min } from "class-validator";
import { PrismaService, resolvePipelineSourceConfig } from "@topwhales-op/core";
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

  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  searchQueries!: string[];

  @IsArray()
  @ArrayMaxSize(50)
  @IsUrl({}, { each: true })
  @MaxLength(500, { each: true })
  trackedRssFeeds!: string[];

  @IsBoolean()
  hackerNewsEnabled!: boolean;

  @IsBoolean()
  redditEnabled!: boolean;

  @IsBoolean()
  githubEnabled!: boolean;

  @IsBoolean()
  rssEnabled!: boolean;
}

const DEFAULTS = {
  generateServicePackages: true,
  minScoreThreshold: 0,
  allowedComplexity: COMPLEXITY_LEVELS,
  ...resolvePipelineSourceConfig(null),
};

@UseGuards(JwtAuthGuard)
@Controller("settings/workflow")
export class WorkflowConfigController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async get(@CurrentUser() user: AuthUser) {
    const config = await this.prisma.workflowConfig.findUnique({ where: { workspaceId: user.workspaceId } });
    if (!config) return DEFAULTS;
    return {
      generateServicePackages: config.generateServicePackages,
      minScoreThreshold: config.minScoreThreshold,
      allowedComplexity: config.allowedComplexity,
      ...resolvePipelineSourceConfig(config),
    };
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
