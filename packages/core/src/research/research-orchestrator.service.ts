import { Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { SignalCollectorAgent } from "../agents/signal-collector.agent";
import { OpportunityAnalystAgent } from "../agents/opportunity-analyst.agent";
import { ScoringAgent } from "../agents/scoring.agent";
import { ServiceGeneratorAgent } from "../agents/service-generator.agent";
import { CompanyMaturityAgent } from "../agents/company-maturity.agent";
import { CrunchbaseClient, CrunchbaseEnrichment } from "../enrichment/crunchbase.client";
import { RawSignal } from "../agents/sources/types";
import { Prisma, RunTrigger } from "@prisma/client";

@Injectable()
export class ResearchOrchestratorService {
  private readonly logger = new Logger(ResearchOrchestratorService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly signalCollector: SignalCollectorAgent,
    private readonly analyst: OpportunityAnalystAgent,
    private readonly scorer: ScoringAgent,
    private readonly serviceGenerator: ServiceGeneratorAgent,
    private readonly maturityAgent: CompanyMaturityAgent,
    private readonly crunchbaseClient: CrunchbaseClient,
  ) {}

  /** Runs the full pipeline: collect -> analyze -> score -> package. Used by both scheduled and on-demand triggers. */
  async runResearch(workspaceId: string, trigger: RunTrigger, targetCompany?: string): Promise<string> {
    const run = await this.prisma.researchRun.create({
      data: { workspaceId, trigger, status: "RUNNING", targetCompany },
    });

    try {
      const config = await this.prisma.workflowConfig.findUnique({ where: { workspaceId } });
      const generateServicePackages = config?.generateServicePackages ?? true;
      const minScoreThreshold = config?.minScoreThreshold ?? 0;
      const allowedComplexity = config?.allowedComplexity ?? ["low", "medium", "high"];

      const rawSignals = await this.logStage(run.id, "SignalCollector", () =>
        targetCompany
          ? this.signalCollector.collectCompanySignals(targetCompany)
          : this.signalCollector.collectMarketSignals(),
      );

      let company: { id: string } | null = null;
      if (targetCompany) {
        const existing = await this.prisma.company.findFirst({ where: { workspaceId, name: targetCompany } });
        company = existing
          ? await this.prisma.company.update({ where: { id: existing.id }, data: { lastAnalyzedAt: new Date() } })
          : await this.prisma.company.create({ data: { workspaceId, name: targetCompany, lastAnalyzedAt: new Date() } });

        await this.assessCompanyMaturity(workspaceId, company.id, targetCompany, rawSignals);
      }

      let createdCount = 0;
      for (const raw of rawSignals) {
        const signal = await this.prisma.signal.create({
          data: { researchRunId: run.id, ...raw },
        });

        try {
          const analysis = await this.analyst.analyze(raw);
          if (!analysis.isOpportunity) continue;

          const score = await this.scorer.score(analysis);
          if (score.totalScore < minScoreThreshold || !allowedComplexity.includes(analysis.complexity)) {
            this.logger.log(`Filtered out signal ${signal.id} by workflow rules (score ${score.totalScore}, complexity ${analysis.complexity})`);
            continue;
          }

          const servicePackage = generateServicePackages ? await this.serviceGenerator.generate(analysis) : null;

          await this.prisma.opportunity.create({
            data: {
              workspaceId,
              signalId: signal.id,
              companyId: company?.id,
              problemSummary: analysis.problemSummary,
              businessImpact: analysis.businessImpact,
              rootCause: analysis.rootCause,
              currentProcess: analysis.currentProcess,
              recommendedSolution: analysis.recommendedSolution,
              recommendedLLM: analysis.recommendedLLM,
              recommendedTools: analysis.recommendedTools,
              complexity: analysis.complexity,
              estDevTime: analysis.estDevTime,
              score: { create: score },
              ...(servicePackage ? { servicePackage: { create: servicePackage } } : {}),
            },
          });
          createdCount++;
        } catch (err) {
          this.logger.warn(`Skipping signal ${signal.id}: ${(err as Error).message}`);
        }
      }

      await this.prisma.researchRun.update({
        where: { id: run.id },
        data: { status: "COMPLETED", finishedAt: new Date() },
      });
      this.logger.log(`Run ${run.id} completed: ${rawSignals.length} signals, ${createdCount} opportunities created`);
    } catch (err) {
      await this.prisma.researchRun.update({
        where: { id: run.id },
        data: { status: "FAILED", finishedAt: new Date(), error: (err as Error).message },
      });
      throw err;
    }

    return run.id;
  }

  /** Synthesizes an AI-maturity profile from the signals gathered for this company. Never throws — a failed
   *  assessment shouldn't fail the whole research run, since opportunity discovery already succeeded by this point. */
  private async assessCompanyMaturity(workspaceId: string, companyId: string, companyName: string, signals: RawSignal[]): Promise<void> {
    const enrichment = await this.lookupEnrichment(workspaceId, companyName);

    if (signals.length === 0) {
      await this.prisma.company.update({
        where: { id: companyId },
        data: {
          profile: {
            summary: "No public signals were found for this company, so AI maturity could not be assessed.",
            rubric: [],
            signalsConsidered: 0,
            generatedAt: new Date().toISOString(),
            enrichment,
          } as unknown as Prisma.InputJsonValue,
          aiMaturityScore: null,
        },
      });
      return;
    }

    try {
      const result = await this.maturityAgent.assess(companyName, signals, enrichment);
      await this.prisma.company.update({
        where: { id: companyId },
        data: {
          profile: {
            summary: result.summary,
            rubric: result.rubric,
            signalsConsidered: signals.length,
            generatedAt: new Date().toISOString(),
            enrichment,
          } as unknown as Prisma.InputJsonValue,
          aiMaturityScore: result.score,
        },
      });
    } catch (err) {
      this.logger.warn(`Company maturity assessment failed for ${companyName}: ${(err as Error).message}`);
    }
  }

  /** Looks up paid Crunchbase enrichment for a company, opt-in per workspace. Returns null (never throws)
   *  when no key is configured or the lookup fails — enrichment is additive, not required. */
  private async lookupEnrichment(workspaceId: string, companyName: string): Promise<CrunchbaseEnrichment | null> {
    const workspace = await this.prisma.workspace.findUnique({ where: { id: workspaceId } });
    if (!workspace?.crunchbaseApiKey) return null;
    return this.crunchbaseClient.lookupCompany(companyName, workspace.crunchbaseApiKey);
  }

  private async logStage<T>(runId: string, agentName: string, fn: () => Promise<T>): Promise<T> {
    const log = await this.prisma.agentLog.create({
      data: { researchRunId: runId, agentName, status: "RUNNING" },
    });
    try {
      const result = await fn();
      await this.prisma.agentLog.update({
        where: { id: log.id },
        data: { status: "COMPLETED", finishedAt: new Date(), summary: Array.isArray(result) ? `${result.length} items` : "ok" },
      });
      return result;
    } catch (err) {
      await this.prisma.agentLog.update({
        where: { id: log.id },
        data: { status: "FAILED", finishedAt: new Date(), error: (err as Error).message },
      });
      throw err;
    }
  }
}
