import { Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { SignalCollectorAgent } from "../agents/signal-collector.agent";
import { OpportunityAnalystAgent } from "../agents/opportunity-analyst.agent";
import { ScoringAgent } from "../agents/scoring.agent";
import { ServiceGeneratorAgent } from "../agents/service-generator.agent";
import { cosineSimilarity, embedText } from "../embeddings/text-embedding";
import { RunTrigger } from "@prisma/client";

const DEFAULT_DUPLICATE_SIMILARITY_THRESHOLD = 0.6;
const RECENT_SIGNAL_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

interface EmbeddedSignal {
  id: string;
  embedding: number[];
  capturedAt: Date;
}

/** Among candidates whose similarity to `embedding` clears `threshold`, returns the one captured earliest (or null). */
function findEarliestDuplicate(
  embedding: number[],
  candidates: EmbeddedSignal[],
  threshold: number,
): EmbeddedSignal | null {
  let earliest: EmbeddedSignal | null = null;
  for (const candidate of candidates) {
    if (cosineSimilarity(embedding, candidate.embedding) < threshold) continue;
    if (!earliest || candidate.capturedAt < earliest.capturedAt) earliest = candidate;
  }
  return earliest;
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
      const duplicateSimilarityThreshold = config?.duplicateSimilarityThreshold ?? DEFAULT_DUPLICATE_SIMILARITY_THRESHOLD;

      const rawSignals = await this.logStage(run.id, "SignalCollector", () =>
        targetCompany
          ? this.signalCollector.collectCompanySignals(targetCompany)
          : this.signalCollector.collectMarketSignals(),
      );

      // Loaded once and kept in memory as new signals are processed, rather than re-querying per
      // signal — cheap at current data volumes and avoids a vector DB for what's ultimately a
      // small, short-lived comparison set (30 days of one workspace's signals).
      const recentSignals = await this.loadRecentSignalEmbeddings(workspaceId);

      let company: { id: string } | null = null;
      if (targetCompany) {
        const existing = await this.prisma.company.findFirst({ where: { workspaceId, name: targetCompany } });
        company = existing
          ? await this.prisma.company.update({ where: { id: existing.id }, data: { lastAnalyzedAt: new Date() } })
          : await this.prisma.company.create({ data: { workspaceId, name: targetCompany, lastAnalyzedAt: new Date() } });
      }

      let createdCount = 0;
      let duplicateCount = 0;
      for (const raw of rawSignals) {
        const embedding = embedText(`${raw.title}\n${raw.content.slice(0, 500)}`);
        const duplicateOf = findEarliestDuplicate(embedding, recentSignals, duplicateSimilarityThreshold);

        const signal = await this.prisma.signal.create({
          data: { researchRunId: run.id, ...raw, embedding, duplicateOfId: duplicateOf?.id },
        });
        recentSignals.push({ id: signal.id, embedding, capturedAt: signal.capturedAt });

        if (duplicateOf) {
          duplicateCount++;
          this.logger.log(`Signal ${signal.id} treated as a duplicate of ${duplicateOf.id} (similarity >= ${duplicateSimilarityThreshold}), skipping analysis`);
          continue;
        }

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
      this.logger.log(
        `Run ${run.id} completed: ${rawSignals.length} signals (${duplicateCount} duplicates), ${createdCount} opportunities created`,
      );
    } catch (err) {
      await this.prisma.researchRun.update({
        where: { id: run.id },
        data: { status: "FAILED", finishedAt: new Date(), error: (err as Error).message },
      });
      throw err;
    }

    return run.id;
  }

  /** Signals from the last 30 days with an embedding already computed, across this workspace's runs
   *  (dedup is scoped per-workspace — a story workspace A already saw shouldn't suppress it for workspace B). */
  private async loadRecentSignalEmbeddings(workspaceId: string): Promise<EmbeddedSignal[]> {
    const since = new Date(Date.now() - RECENT_SIGNAL_WINDOW_MS);
    const rows = await this.prisma.signal.findMany({
      where: { researchRun: { workspaceId }, capturedAt: { gte: since }, embedding: { isEmpty: false } },
      select: { id: true, embedding: true, capturedAt: true },
    });
    return rows;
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
