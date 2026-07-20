import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Patch, Post, UseGuards } from "@nestjs/common";
import { PrismaService, RoadmapGeneratorAgent, buildResourceUrl } from "@topwhales-op/core";
import type { OpportunityAnalysis, RoadmapResourceResult } from "@topwhales-op/core";
import { JwtAuthGuard } from "@/auth/guards/jwt-auth.guard";
import { CurrentUser, AuthUser } from "@/auth/decorators/current-user.decorator";

const ROADMAP_INCLUDE = {
  milestones: { include: { resources: true }, orderBy: { order: "asc" as const } },
  resources: { where: { milestoneId: null } },
};

@UseGuards(JwtAuthGuard)
@Controller()
export class RoadmapController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly roadmapGenerator: RoadmapGeneratorAgent,
  ) {}

  @Get("opportunities/:id/roadmap")
  async get(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    const opportunity = await this.prisma.opportunity.findFirst({
      where: { id, workspaceId: user.workspaceId, deletedAt: null },
    });
    if (!opportunity) throw new NotFoundException();
    return this.prisma.learningRoadmap.findUnique({
      where: { opportunityId: id },
      include: ROADMAP_INCLUDE,
    });
  }

  @Post("opportunities/:id/roadmap")
  async generate(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    const opportunity = await this.prisma.opportunity.findFirst({
      where: { id, workspaceId: user.workspaceId, deletedAt: null },
    });
    if (!opportunity) throw new NotFoundException();
    if (opportunity.status !== "INTERESTED") {
      throw new BadRequestException("Mark this opportunity Interested before generating a roadmap");
    }

    const existing = await this.prisma.learningRoadmap.findUnique({
      where: { opportunityId: id },
      include: ROADMAP_INCLUDE,
    });
    if (existing) return existing;

    const analysis: OpportunityAnalysis = {
      isOpportunity: true,
      problemSummary: opportunity.problemSummary,
      businessImpact: opportunity.businessImpact,
      rootCause: opportunity.rootCause,
      currentProcess: opportunity.currentProcess,
      recommendedSolution: opportunity.recommendedSolution,
      recommendedLLM: opportunity.recommendedLLM,
      recommendedTools: opportunity.recommendedTools,
      complexity: opportunity.complexity as "low" | "medium" | "high",
      estDevTime: opportunity.estDevTime,
    };

    const result = await this.roadmapGenerator.generate(analysis);

    // RoadmapResource has two parents (roadmap + optional milestone), so it can't be created
    // via a single nested write two levels deep — create the roadmap+milestones first, then
    // bulk-insert resources referencing the now-known roadmap/milestone ids.
    const roadmap = await this.prisma.learningRoadmap.create({
      data: {
        opportunityId: id,
        overallSummary: result.overallSummary,
        estimatedTimeToProficiency: result.estimatedTimeToProficiency,
        monetizationGuidance: result.monetizationGuidance,
        careerPaths: result.careerPaths,
        businessIdeas: result.businessIdeas,
        milestones: {
          create: result.milestones.map((m, order) => ({
            order,
            title: m.title,
            description: m.description,
            estimatedTime: m.estimatedTime,
            exercises: m.exercises,
          })),
        },
      },
      include: { milestones: { orderBy: { order: "asc" } } },
    });

    const resourceRows: {
      roadmapId: string;
      milestoneId: string | null;
      title: string;
      type: RoadmapResourceResult["type"];
      searchQuery: string;
      url: string;
    }[] = [];
    result.milestones.forEach((m, order) => {
      const milestone = roadmap.milestones[order];
      m.resources.forEach((r) => {
        resourceRows.push({
          roadmapId: roadmap.id,
          milestoneId: milestone.id,
          title: r.title,
          type: r.type,
          searchQuery: r.searchQuery,
          url: buildResourceUrl(r.type, r.searchQuery),
        });
      });
    });
    result.overallResources.forEach((r) => {
      resourceRows.push({
        roadmapId: roadmap.id,
        milestoneId: null,
        title: r.title,
        type: r.type,
        searchQuery: r.searchQuery,
        url: buildResourceUrl(r.type, r.searchQuery),
      });
    });
    await this.prisma.roadmapResource.createMany({ data: resourceRows });

    return this.prisma.learningRoadmap.findUnique({ where: { id: roadmap.id }, include: ROADMAP_INCLUDE });
  }

  @Get("opportunities/:id/roadmap/next-steps")
  async nextSteps(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    const opportunity = await this.prisma.opportunity.findFirst({
      where: { id, workspaceId: user.workspaceId, deletedAt: null },
    });
    if (!opportunity) throw new NotFoundException();

    const nextMilestone = await this.prisma.roadmapMilestone.findFirst({
      where: { roadmap: { opportunityId: id }, completed: false },
      orderBy: { order: "asc" },
      include: { resources: true },
    });

    const candidates = await this.prisma.opportunity.findMany({
      where: {
        workspaceId: user.workspaceId,
        status: "INTERESTED",
        roadmap: null,
        deletedAt: null,
        id: { not: id },
      },
      include: { score: true },
    });
    const relatedOpportunities = candidates
      .filter(
        (c) =>
          c.recommendedLLM === opportunity.recommendedLLM ||
          c.recommendedTools.some((t) => opportunity.recommendedTools.includes(t)),
      )
      .slice(0, 3);

    return { nextMilestone, relatedOpportunities };
  }

  @Patch("roadmap/milestones/:id")
  async toggleMilestone(@Param("id") id: string, @Body("completed") completed: boolean, @CurrentUser() user: AuthUser) {
    const milestone = await this.prisma.roadmapMilestone.findFirst({
      where: { id, roadmap: { opportunity: { workspaceId: user.workspaceId } } },
    });
    if (!milestone) throw new NotFoundException();
    return this.prisma.roadmapMilestone.update({ where: { id }, data: { completed } });
  }

  @Patch("roadmap/resources/:id")
  async toggleResource(@Param("id") id: string, @Body("saved") saved: boolean, @CurrentUser() user: AuthUser) {
    const resource = await this.prisma.roadmapResource.findFirst({
      where: { id, roadmap: { opportunity: { workspaceId: user.workspaceId } } },
    });
    if (!resource) throw new NotFoundException();
    return this.prisma.roadmapResource.update({ where: { id }, data: { saved } });
  }
}
