import { ResearchOrchestratorService } from "./research-orchestrator.service";
import { PrismaService } from "../prisma/prisma.service";
import { SignalCollectorAgent } from "../agents/signal-collector.agent";
import { OpportunityAnalystAgent, OpportunityAnalysis } from "../agents/opportunity-analyst.agent";
import { ScoringAgent, OpportunityScoreResult } from "../agents/scoring.agent";
import { ServiceGeneratorAgent } from "../agents/service-generator.agent";
import { ScoreAlertService } from "../notifications/score-alert.service";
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
    signal: { create: jest.Mock };
    opportunity: { create: jest.Mock };
  };
  let signalCollector: jest.Mocked<Pick<SignalCollectorAgent, "collectMarketSignals">>;
  let analyst: jest.Mocked<Pick<OpportunityAnalystAgent, "analyze">>;
  let scorer: jest.Mocked<Pick<ScoringAgent, "score">>;
  let serviceGenerator: jest.Mocked<Pick<ServiceGeneratorAgent, "generate">>;
  let scoreAlerts: jest.Mocked<Pick<ScoreAlertService, "notifyIfThresholdCrossed">>;
  let orchestrator: ResearchOrchestratorService;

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
      signal: { create: jest.fn().mockResolvedValue({ id: "signal-1" }) },
      opportunity: { create: jest.fn().mockResolvedValue({ id: "opportunity-1" }) },
    };
    signalCollector = { collectMarketSignals: jest.fn().mockResolvedValue([RAW_SIGNAL]) };
    analyst = { analyze: jest.fn() };
    scorer = { score: jest.fn() };
    serviceGenerator = { generate: jest.fn().mockResolvedValue({ name: "Onboarding Autopilot" }) };
    scoreAlerts = { notifyIfThresholdCrossed: jest.fn().mockResolvedValue(undefined) };

    orchestrator = new ResearchOrchestratorService(
      prisma as unknown as PrismaService,
      signalCollector as unknown as SignalCollectorAgent,
      analyst as unknown as OpportunityAnalystAgent,
      scorer as unknown as ScoringAgent,
      serviceGenerator as unknown as ServiceGeneratorAgent,
      scoreAlerts as unknown as ScoreAlertService,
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
  });

  it("excludes an opportunity whose score is one point below minScoreThreshold", async () => {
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
  });

  it("excludes an opportunity whose complexity is not in allowedComplexity, even with a high score", async () => {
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

  it("fires the score-threshold notification for the newly created opportunity", async () => {
    prisma.workflowConfig.findUnique.mockResolvedValue({
      generateServicePackages: true,
      minScoreThreshold: 0,
      allowedComplexity: ["low", "medium", "high"],
    });
    analyst.analyze.mockResolvedValue(makeAnalysis("medium"));
    scorer.score.mockResolvedValue(makeScore(90));

    await orchestrator.runResearch("workspace-1", "MANUAL");

    expect(scoreAlerts.notifyIfThresholdCrossed).toHaveBeenCalledWith(
      "workspace-1",
      { id: "opportunity-1", problemSummary: "Manual onboarding data entry" },
      expect.objectContaining({ totalScore: 90 }),
    );
  });

  it("does not fire the score-threshold notification for a signal filtered out by workflow rules", async () => {
    prisma.workflowConfig.findUnique.mockResolvedValue({
      generateServicePackages: true,
      minScoreThreshold: 50,
      allowedComplexity: ["low", "medium", "high"],
    });
    analyst.analyze.mockResolvedValue(makeAnalysis("medium"));
    scorer.score.mockResolvedValue(makeScore(10));

    await orchestrator.runResearch("workspace-1", "MANUAL");

    expect(scoreAlerts.notifyIfThresholdCrossed).not.toHaveBeenCalled();
  });
});
