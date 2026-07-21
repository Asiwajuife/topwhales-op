import { Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { SignalCollectorAgent } from "../agents/signal-collector.agent";
import { OpportunityAnalystAgent } from "../agents/opportunity-analyst.agent";
import { ScoringAgent } from "../agents/scoring.agent";
import { ServiceGeneratorAgent, ServicePackageResult } from "../agents/service-generator.agent";
import { LlmUsage } from "../agents/clients/llm.client";
import { RunTrigger, SignalOutcome } from "@prisma/client";

type StageFailureOutcome = "ANALYSIS_FAILED" | "SCORING_FAILED" | "PACKAGING_FAILED";

/** Tags which pipeline stage an error came from, so the single catch block in the per-signal loop can record the right outcome. */
class SignalStageError extends Error {
  constructor(
    public readonly outcome: StageFailureOutcome,
    cause: unknown,
  ) {
    super(cause instanceof Error ? cause.message : String(cause));
  }
}

interface StageCounters {
  attempted: number;
  failed: number;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
}

function newStageCounters(): StageCounters {
  return { attempted: 0, failed: 0, inputTokens: 0, outputTokens: 0, estimatedCostUsd: 0 };
}

/** Accumulates every Claude call's usage for a stage, so its AgentLog reflects the run's total spend for that stage. */
function accumulateUsage(counters: StageCounters) {
  return (usage: LlmUsage) => {
    counters.inputTokens += usage.inputTokens;
    counters.outputTokens += usage.outputTokens;
    counters.estimatedCostUsd += usage.estimatedCostUsd;
  };
}

@Injectable()
export class ResearchOrchestratorService {
  private readonly logger = new Logger(ResearchOrchestratorService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly signalCollector: SignalCollectorAgent,
    private readonly analyst: OpportunityAnalystAgent,
    private readonly scorer: ScoringAgent,
    private readonly serviceGenerator: ServiceGeneratorAgent,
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
      }

      const stageStartedAt = new Date();
      const analysisStage: StageCounters = newStageCounters();
      const scoringStage: StageCounters = newStageCounters();
      const packagingStage: StageCounters = newStageCounters();
      const onAnalysisUsage = accumulateUsage(analysisStage);
      const onScoringUsage = accumulateUsage(scoringStage);
      const onPackagingUsage = accumulateUsage(packagingStage);

      let createdCount = 0;
      for (const raw of rawSignals) {
        const signal = await this.prisma.signal.create({
          data: { researchRunId: run.id, ...raw },
        });

        let retryCount = 0;
        const onRetry = () => {
          retryCount++;
        };

        try {
          analysisStage.attempted++;
          const analysis = await this.stage("ANALYSIS_FAILED", () => this.analyst.analyze(raw, onRetry, onAnalysisUsage));

          if (!analysis.isOpportunity) {
            await this.recordOutcome(signal.id, "NOT_AN_OPPORTUNITY", null, retryCount);
            continue;
          }

          scoringStage.attempted++;
          const score = await this.stage("SCORING_FAILED", () => this.scorer.score(analysis, onRetry, onScoringUsage));

          if (score.totalScore < minScoreThreshold || !allowedComplexity.includes(analysis.complexity)) {
            const reason =
              score.totalScore < minScoreThreshold
                ? `score ${score.totalScore} below threshold ${minScoreThreshold}`
                : `complexity "${analysis.complexity}" not in allowed list [${allowedComplexity.join(", ")}]`;
            this.logger.log(`Filtered out signal ${signal.id} by workflow rules (score ${score.totalScore}, complexity ${analysis.complexity})`);
            await this.recordOutcome(signal.id, "FILTERED_BY_RULES", reason, retryCount);
            continue;
          }

          let servicePackage: ServicePackageResult | null = null;
          if (generateServicePackages) {
            packagingStage.attempted++;
            servicePackage = await this.stage("PACKAGING_FAILED", () =>
              this.serviceGenerator.generate(analysis, onRetry, onPackagingUsage),
            );
          }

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
          await this.recordOutcome(signal.id, "OPPORTUNITY_CREATED", null, retryCount);
          createdCount++;
        } catch (err) {
          if (err instanceof SignalStageError) {
            if (err.outcome === "ANALYSIS_FAILED") analysisStage.failed++;
            else if (err.outcome === "SCORING_FAILED") scoringStage.failed++;
            else packagingStage.failed++;
            this.logger.warn(`Skipping signal ${signal.id} (${err.outcome} after ${retryCount} retries): ${err.message}`);
            await this.recordOutcome(signal.id, err.outcome, err.message, retryCount);
          } else {
            // Not a stage failure (analyze/score/generate already succeeded) - most likely the
            // opportunity.create() write itself failed after all three LLM stages completed.
            this.logger.warn(`Skipping signal ${signal.id} (SAVE_FAILED): ${(err as Error).message}`);
            await this.recordOutcome(signal.id, "SAVE_FAILED", (err as Error).message, retryCount).catch(() => {});
          }
        }
      }

      const stageFinishedAt = new Date();
      await Promise.all([
        this.recordStageLog(run.id, "OpportunityAnalyst", analysisStage, stageStartedAt, stageFinishedAt),
        this.recordStageLog(run.id, "Scoring", scoringStage, stageStartedAt, stageFinishedAt),
        this.recordStageLog(run.id, "ServiceGenerator", packagingStage, stageStartedAt, stageFinishedAt),
      ]);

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

  /** Wraps a pipeline stage call so a failure can be attributed to the right stage in the per-signal loop's single catch block. */
  private async stage<T>(outcome: StageFailureOutcome, fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (err) {
      throw new SignalStageError(outcome, err);
    }
  }

  private recordOutcome(signalId: string, outcome: SignalOutcome, reason: string | null, retryCount: number) {
    return this.prisma.signal.update({
      where: { id: signalId },
      data: { outcome, outcomeReason: reason, retryCount },
    });
  }

  private recordStageLog(runId: string, agentName: string, counters: StageCounters, startedAt: Date, finishedAt: Date) {
    const summary = `${counters.attempted} attempted, ${counters.failed} failed`;
    return this.prisma.agentLog.create({
      data: {
        researchRunId: runId,
        agentName,
        status: counters.failed > 0 && counters.failed === counters.attempted && counters.attempted > 0 ? "FAILED" : "COMPLETED",
        summary,
        startedAt,
        finishedAt,
        inputTokens: counters.inputTokens,
        outputTokens: counters.outputTokens,
        estimatedCostUsd: counters.estimatedCostUsd,
      },
    });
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
