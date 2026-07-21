import { ResearchOrchestratorService } from "./research-orchestrator.service";
import { PrismaService } from "../prisma/prisma.service";
import { SignalCollectorAgent } from "../agents/signal-collector.agent";
import { OpportunityAnalystAgent, OpportunityAnalysis } from "../agents/opportunity-analyst.agent";
import { ScoringAgent, OpportunityScoreResult } from "../agents/scoring.agent";
import { ServiceGeneratorAgent } from "../agents/service-generator.agent";
import { RawSignal } from "../agents/sources/types";

const RAW_SIGNAL: RawSignal = {
  source: "hackernews",
  url: "https://news.ycombinator.com/item?id=1",
  title: "Looking for a way to automate our onboarding paperwork",
  content: "We spend 15 hours a week manually re-entering onboarding forms into our HR system.",
};

function makeAnalysis(complexity: "low" | "medium" | "high" = "medium"): OpportunityAnalysis {
  return {
    isOpportunity: true,
    problemSummary: "Manual onboarding data entry",
    businessImpact: "15 hours/week lost",
    rootCause: "No integration between the form tool and the HR system",
    currentProcess: "HR re-types every submission by hand",
    recommendedSolution: "Automated form-to-HR-system sync",
    recommendedLLM: "claude-sonnet-5",
    recommendedTools: ["Zapier"],
    complexity,
    estDevTime: "2 weeks",
  };
}

function makeScore(totalScore: number): OpportunityScoreResult {
  return {
    demand: 5,
    competition: 5,
    profitability: 5,
    easeOfImplementation: 5,
    aiReadiness: 5,
    recurringRevenue: 5,
    scalability: 5,
    marketGrowth: 5,
    urgency: 5,
    salesDifficulty: 5,
    totalScore,
  };
}

describe("ResearchOrchestratorService — workflow filtering", () => {
  let prisma: {
    researchRun: { create: jest.Mock; update: jest.Mock };
    workflowConfig: { findUnique: jest.Mock };
    agentLog: { create: jest.Mock; update: jest.Mock };
    signal: { create: jest.Mock; update: jest.Mock };
    opportunity: { create: jest.Mock };
  };
  let signalCollector: jest.Mocked<Pick<SignalCollectorAgent, "collectMarketSignals">>;
  let analyst: jest.Mocked<Pick<OpportunityAnalystAgent, "analyze">>;
  let scorer: jest.Mocked<Pick<ScoringAgent, "score">>;
  let serviceGenerator: jest.Mocked<Pick<ServiceGeneratorAgent, "generate">>;
  let orchestrator: ResearchOrchestratorService;

  function signalUpdateCalls() {
    return prisma.signal.update.mock.calls.map((call) => call[0]);
  }

  function agentLogFor(agentName: string) {
    return prisma.agentLog.create.mock.calls.map((call) => call[0].data).find((data) => data.agentName === agentName);
  }

  beforeEach(() => {
    prisma = {
      researchRun: {
        create: jest.fn().mockResolvedValue({ id: "run-1" }),
        update: jest.fn().mockResolvedValue({}),
      },
      workflowConfig: { findUnique: jest.fn() },
      agentLog: {
        create: jest.fn().mockResolvedValue({ id: "log-1" }),
        update: jest.fn().mockResolvedValue({}),
      },
      signal: {
        create: jest.fn().mockResolvedValue({ id: "signal-1" }),
        update: jest.fn().mockResolvedValue({}),
      },
      opportunity: { create: jest.fn().mockResolvedValue({ id: "opportunity-1" }) },
    };
    signalCollector = { collectMarketSignals: jest.fn().mockResolvedValue([RAW_SIGNAL]) };
    analyst = { analyze: jest.fn() };
    scorer = { score: jest.fn() };
    serviceGenerator = { generate: jest.fn().mockResolvedValue({ name: "Onboarding Autopilot" }) };

    orchestrator = new ResearchOrchestratorService(
      prisma as unknown as PrismaService,
      signalCollector as unknown as SignalCollectorAgent,
      analyst as unknown as OpportunityAnalystAgent,
      scorer as unknown as ScoringAgent,
      serviceGenerator as unknown as ServiceGeneratorAgent,
    );
  });

  it("includes an opportunity whose score is exactly equal to minScoreThreshold (boundary: not less-than)", async () => {
    prisma.workflowConfig.findUnique.mockResolvedValue({
      generateServicePackages: true,
      minScoreThreshold: 50,
      allowedComplexity: ["low", "medium", "high"],
    });
    analyst.analyze.mockResolvedValue(makeAnalysis("medium"));
    scorer.score.mockResolvedValue(makeScore(50));

    await orchestrator.runResearch("workspace-1", "MANUAL");

    expect(prisma.opportunity.create).toHaveBeenCalledTimes(1);
    expect(signalUpdateCalls()).toContainEqual({
      where: { id: "signal-1" },
      data: { outcome: "OPPORTUNITY_CREATED", outcomeReason: null, retryCount: 0 },
    });
  });

  it("excludes an opportunity whose score is one point below minScoreThreshold, recording why", async () => {
    prisma.workflowConfig.findUnique.mockResolvedValue({
      generateServicePackages: true,
      minScoreThreshold: 50,
      allowedComplexity: ["low", "medium", "high"],
    });
    analyst.analyze.mockResolvedValue(makeAnalysis("medium"));
    scorer.score.mockResolvedValue(makeScore(49));

    await orchestrator.runResearch("workspace-1", "MANUAL");

    expect(prisma.opportunity.create).not.toHaveBeenCalled();
    expect(serviceGenerator.generate).not.toHaveBeenCalled();
    expect(signalUpdateCalls()).toContainEqual({
      where: { id: "signal-1" },
      data: { outcome: "FILTERED_BY_RULES", outcomeReason: "score 49 below threshold 50", retryCount: 0 },
    });
  });

  it("excludes an opportunity whose complexity is not in allowedComplexity, even with a high score, recording why", async () => {
    prisma.workflowConfig.findUnique.mockResolvedValue({
      generateServicePackages: true,
      minScoreThreshold: 0,
      allowedComplexity: ["low", "medium"], // "high" is disallowed
    });
    analyst.analyze.mockResolvedValue(makeAnalysis("high"));
    scorer.score.mockResolvedValue(makeScore(100));

    await orchestrator.runResearch("workspace-1", "MANUAL");

    expect(prisma.opportunity.create).not.toHaveBeenCalled();
    expect(serviceGenerator.generate).not.toHaveBeenCalled();
    expect(signalUpdateCalls()).toContainEqual({
      where: { id: "signal-1" },
      data: { outcome: "FILTERED_BY_RULES", outcomeReason: 'complexity "high" not in allowed list [low, medium]', retryCount: 0 },
    });
  });

  it("includes an opportunity whose complexity is the sole allowed value (boundary: exact match)", async () => {
    prisma.workflowConfig.findUnique.mockResolvedValue({
      generateServicePackages: true,
      minScoreThreshold: 0,
      allowedComplexity: ["high"],
    });
    analyst.analyze.mockResolvedValue(makeAnalysis("high"));
    scorer.score.mockResolvedValue(makeScore(10));

    await orchestrator.runResearch("workspace-1", "MANUAL");

    expect(prisma.opportunity.create).toHaveBeenCalledTimes(1);
    const createArgs = prisma.opportunity.create.mock.calls[0][0];
    expect(createArgs.data.score.create.totalScore).toBe(10);
  });

  it("records NOT_AN_OPPORTUNITY when the analyst rejects the signal, without scoring or packaging", async () => {
    prisma.workflowConfig.findUnique.mockResolvedValue({
      generateServicePackages: true,
      minScoreThreshold: 0,
      allowedComplexity: ["low", "medium", "high"],
    });
    analyst.analyze.mockResolvedValue({ ...makeAnalysis(), isOpportunity: false });

    await orchestrator.runResearch("workspace-1", "MANUAL");

    expect(scorer.score).not.toHaveBeenCalled();
    expect(serviceGenerator.generate).not.toHaveBeenCalled();
    expect(signalUpdateCalls()).toContainEqual({
      where: { id: "signal-1" },
      data: { outcome: "NOT_AN_OPPORTUNITY", outcomeReason: null, retryCount: 0 },
    });
  });

  it("records ANALYSIS_FAILED with the error message and retry count when analysis fails after retries", async () => {
    prisma.workflowConfig.findUnique.mockResolvedValue({
      generateServicePackages: true,
      minScoreThreshold: 0,
      allowedComplexity: ["low", "medium", "high"],
    });
    analyst.analyze.mockImplementation(async (_signal, onRetry) => {
      onRetry?.();
      onRetry?.();
      throw new Error("Claude call gave up (retries exhausted)");
    });

    await orchestrator.runResearch("workspace-1", "MANUAL");

    expect(scorer.score).not.toHaveBeenCalled();
    expect(signalUpdateCalls()).toContainEqual({
      where: { id: "signal-1" },
      data: { outcome: "ANALYSIS_FAILED", outcomeReason: "Claude call gave up (retries exhausted)", retryCount: 2 },
    });
  });

  it("records SCORING_FAILED (not ANALYSIS_FAILED) when scoring throws after analysis already succeeded", async () => {
    prisma.workflowConfig.findUnique.mockResolvedValue({
      generateServicePackages: true,
      minScoreThreshold: 0,
      allowedComplexity: ["low", "medium", "high"],
    });
    analyst.analyze.mockResolvedValue(makeAnalysis());
    scorer.score.mockRejectedValue(new Error("scoring blew up"));

    await orchestrator.runResearch("workspace-1", "MANUAL");

    expect(serviceGenerator.generate).not.toHaveBeenCalled();
    expect(signalUpdateCalls()).toContainEqual({
      where: { id: "signal-1" },
      data: { outcome: "SCORING_FAILED", outcomeReason: "scoring blew up", retryCount: 0 },
    });
  });

  it("writes a per-stage AgentLog summary for OpportunityAnalyst, Scoring, and ServiceGenerator", async () => {
    prisma.workflowConfig.findUnique.mockResolvedValue({
      generateServicePackages: true,
      minScoreThreshold: 0,
      allowedComplexity: ["low", "medium", "high"],
    });
    analyst.analyze.mockResolvedValue(makeAnalysis());
    scorer.score.mockResolvedValue(makeScore(10));

    await orchestrator.runResearch("workspace-1", "MANUAL");

    expect(agentLogFor("OpportunityAnalyst")).toMatchObject({ summary: "1 attempted, 0 failed", status: "COMPLETED" });
    expect(agentLogFor("Scoring")).toMatchObject({ summary: "1 attempted, 0 failed", status: "COMPLETED" });
    expect(agentLogFor("ServiceGenerator")).toMatchObject({ summary: "1 attempted, 0 failed", status: "COMPLETED" });
  });

  it("marks a stage AgentLog as FAILED when every attempt at that stage fails", async () => {
    prisma.workflowConfig.findUnique.mockResolvedValue({
      generateServicePackages: true,
      minScoreThreshold: 0,
      allowedComplexity: ["low", "medium", "high"],
    });
    analyst.analyze.mockRejectedValue(new Error("down"));

    await orchestrator.runResearch("workspace-1", "MANUAL");

    expect(agentLogFor("OpportunityAnalyst")).toMatchObject({ summary: "1 attempted, 1 failed", status: "FAILED" });
    // Scoring/ServiceGenerator were never attempted for this signal, so they're not failures.
    expect(agentLogFor("Scoring")).toMatchObject({ summary: "0 attempted, 0 failed", status: "COMPLETED" });
  });

  it("accumulates Claude token usage and estimated cost per stage onto that stage's AgentLog", async () => {
    prisma.workflowConfig.findUnique.mockResolvedValue({
      generateServicePackages: true,
      minScoreThreshold: 0,
      allowedComplexity: ["low", "medium", "high"],
    });
    analyst.analyze.mockImplementation(async (_signal, _onRetry, onUsage) => {
      onUsage?.({ inputTokens: 100, outputTokens: 50, estimatedCostUsd: 0.001 });
      return makeAnalysis();
    });
    scorer.score.mockImplementation(async (_analysis, _onRetry, onUsage) => {
      onUsage?.({ inputTokens: 40, outputTokens: 10, estimatedCostUsd: 0.0002 });
      return makeScore(10);
    });
    serviceGenerator.generate.mockImplementation(async (_analysis, _onRetry, onUsage) => {
      onUsage?.({ inputTokens: 200, outputTokens: 300, estimatedCostUsd: 0.005 });
      return { name: "Onboarding Autopilot" } as never;
    });

    await orchestrator.runResearch("workspace-1", "MANUAL");

    expect(agentLogFor("OpportunityAnalyst")).toMatchObject({ inputTokens: 100, outputTokens: 50, estimatedCostUsd: 0.001 });
    expect(agentLogFor("Scoring")).toMatchObject({ inputTokens: 40, outputTokens: 10, estimatedCostUsd: 0.0002 });
    expect(agentLogFor("ServiceGenerator")).toMatchObject({ inputTokens: 200, outputTokens: 300, estimatedCostUsd: 0.005 });
  });
});
