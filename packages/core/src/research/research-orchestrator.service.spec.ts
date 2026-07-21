import { ResearchOrchestratorService } from "./research-orchestrator.service";
import { PrismaService } from "../prisma/prisma.service";
import { SignalCollectorAgent } from "../agents/signal-collector.agent";
import { OpportunityAnalystAgent, OpportunityAnalysis } from "../agents/opportunity-analyst.agent";
import { ScoringAgent, OpportunityScoreResult } from "../agents/scoring.agent";
import { ServiceGeneratorAgent } from "../agents/service-generator.agent";
import { RawSignal } from "../agents/sources/types";
import { embedText } from "../embeddings/text-embedding";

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
    signal: { create: jest.Mock; findMany: jest.Mock };
    opportunity: { create: jest.Mock };
  };
  let signalCollector: jest.Mocked<Pick<SignalCollectorAgent, "collectMarketSignals">>;
  let analyst: jest.Mocked<Pick<OpportunityAnalystAgent, "analyze">>;
  let scorer: jest.Mocked<Pick<ScoringAgent, "score">>;
  let serviceGenerator: jest.Mocked<Pick<ServiceGeneratorAgent, "generate">>;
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
      signal: {
        create: jest.fn().mockResolvedValue({ id: "signal-1", capturedAt: new Date() }),
        findMany: jest.fn().mockResolvedValue([]),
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
});

describe("ResearchOrchestratorService — near-duplicate signal detection", () => {
  const FUNDING_STORY_OUTLET_A: RawSignal = {
    source: "hackernews",
    url: "https://news.ycombinator.com/item?id=1",
    title: "Acme raises $40M Series B to automate logistics paperwork",
    content:
      "Acme Inc, a startup building AI tools for freight logistics, announced a $40 million Series B round led by Example Ventures. The company says its platform automates manual paperwork for freight brokers.",
  };
  const FUNDING_STORY_OUTLET_B: RawSignal = {
    source: "reddit",
    url: "https://reddit.com/r/startups/comments/abc123",
    title: "Logistics automation startup Acme lands $40 million",
    content:
      "Acme, a freight logistics startup, has raised a $40 million Series B led by Example Ventures. Acme's platform automates the manual paperwork that freight brokers currently handle by hand.",
  };
  const UNRELATED_STORY: RawSignal = {
    source: "rss",
    url: "https://example.com/bakery-award",
    title: "Local bakery wins award for best sourdough bread in the region",
    content: "The judges praised its crust texture and fermentation process after a blind taste test.",
  };

  let prisma: {
    researchRun: { create: jest.Mock; update: jest.Mock };
    workflowConfig: { findUnique: jest.Mock };
    agentLog: { create: jest.Mock; update: jest.Mock };
    signal: { create: jest.Mock; findMany: jest.Mock };
    opportunity: { create: jest.Mock };
  };
  let signalCollector: jest.Mocked<Pick<SignalCollectorAgent, "collectMarketSignals">>;
  let analyst: jest.Mocked<Pick<OpportunityAnalystAgent, "analyze">>;
  let scorer: jest.Mocked<Pick<ScoringAgent, "score">>;
  let serviceGenerator: jest.Mocked<Pick<ServiceGeneratorAgent, "generate">>;
  let orchestrator: ResearchOrchestratorService;
  let createdIds: number;

  function textOf(raw: RawSignal): string {
    return `${raw.title}\n${raw.content.slice(0, 500)}`;
  }

  beforeEach(() => {
    createdIds = 0;
    prisma = {
      researchRun: {
        create: jest.fn().mockResolvedValue({ id: "run-1" }),
        update: jest.fn().mockResolvedValue({}),
      },
      workflowConfig: { findUnique: jest.fn().mockResolvedValue(null) },
      agentLog: {
        create: jest.fn().mockResolvedValue({ id: "log-1" }),
        update: jest.fn().mockResolvedValue({}),
      },
      signal: {
        create: jest.fn().mockImplementation(({ data }) => {
          createdIds++;
          return Promise.resolve({ id: `signal-${createdIds}`, capturedAt: new Date(), ...data });
        }),
        findMany: jest.fn().mockResolvedValue([]),
      },
      opportunity: { create: jest.fn().mockResolvedValue({ id: "opportunity-1" }) },
    };
    signalCollector = { collectMarketSignals: jest.fn() };
    analyst = { analyze: jest.fn().mockResolvedValue({ isOpportunity: false }) };
    scorer = { score: jest.fn() };
    serviceGenerator = { generate: jest.fn() };

    orchestrator = new ResearchOrchestratorService(
      prisma as unknown as PrismaService,
      signalCollector as unknown as SignalCollectorAgent,
      analyst as unknown as OpportunityAnalystAgent,
      scorer as unknown as ScoringAgent,
      serviceGenerator as unknown as ServiceGeneratorAgent,
    );
  });

  it("analyzes a signal normally when nothing recent is similar enough", async () => {
    signalCollector.collectMarketSignals.mockResolvedValue([FUNDING_STORY_OUTLET_A]);

    await orchestrator.runResearch("workspace-1", "MANUAL");

    expect(analyst.analyze).toHaveBeenCalledTimes(1);
    const createArgs = prisma.signal.create.mock.calls[0][0];
    expect(createArgs.data.duplicateOfId).toBeUndefined();
    expect(createArgs.data.embedding).toEqual(embedText(textOf(FUNDING_STORY_OUTLET_A)));
  });

  it("treats a signal covering the same story (different outlet) as a duplicate and skips analysis", async () => {
    // An earlier signal already in the DB, from a different research run in the same workspace.
    prisma.signal.findMany.mockResolvedValue([
      { id: "earlier-signal", embedding: embedText(textOf(FUNDING_STORY_OUTLET_A)), capturedAt: new Date("2026-01-01") },
    ]);
    signalCollector.collectMarketSignals.mockResolvedValue([FUNDING_STORY_OUTLET_B]);

    await orchestrator.runResearch("workspace-1", "MANUAL");

    expect(analyst.analyze).not.toHaveBeenCalled();
    const createArgs = prisma.signal.create.mock.calls[0][0];
    expect(createArgs.data.duplicateOfId).toBe("earlier-signal");
  });

  it("does not flag genuinely unrelated signals as duplicates of each other", async () => {
    prisma.signal.findMany.mockResolvedValue([
      { id: "earlier-signal", embedding: embedText(textOf(FUNDING_STORY_OUTLET_A)), capturedAt: new Date("2026-01-01") },
    ]);
    signalCollector.collectMarketSignals.mockResolvedValue([UNRELATED_STORY]);

    await orchestrator.runResearch("workspace-1", "MANUAL");

    expect(analyst.analyze).toHaveBeenCalledTimes(1);
    const createArgs = prisma.signal.create.mock.calls[0][0];
    expect(createArgs.data.duplicateOfId).toBeUndefined();
  });

  it("picks the earliest match as duplicateOfId when multiple recent signals clear the threshold", async () => {
    prisma.signal.findMany.mockResolvedValue([
      { id: "later-signal", embedding: embedText(textOf(FUNDING_STORY_OUTLET_A)), capturedAt: new Date("2026-02-01") },
      { id: "earliest-signal", embedding: embedText(textOf(FUNDING_STORY_OUTLET_A)), capturedAt: new Date("2026-01-01") },
    ]);
    signalCollector.collectMarketSignals.mockResolvedValue([FUNDING_STORY_OUTLET_B]);

    await orchestrator.runResearch("workspace-1", "MANUAL");

    const createArgs = prisma.signal.create.mock.calls[0][0];
    expect(createArgs.data.duplicateOfId).toBe("earliest-signal");
  });

  it("detects a duplicate against another signal collected earlier in the same run, not just prior runs", async () => {
    signalCollector.collectMarketSignals.mockResolvedValue([FUNDING_STORY_OUTLET_A, FUNDING_STORY_OUTLET_B]);

    await orchestrator.runResearch("workspace-1", "MANUAL");

    expect(analyst.analyze).toHaveBeenCalledTimes(1); // only the first (outlet A) gets analyzed
    const secondCreateArgs = prisma.signal.create.mock.calls[1][0];
    expect(secondCreateArgs.data.duplicateOfId).toBe("signal-1"); // outlet B is a duplicate of outlet A
  });

  it("uses the workspace's configured duplicateSimilarityThreshold instead of the built-in default", async () => {
    prisma.workflowConfig.findUnique.mockResolvedValue({
      generateServicePackages: true,
      minScoreThreshold: 0,
      allowedComplexity: ["low", "medium", "high"],
      duplicateSimilarityThreshold: 0.99, // stricter than the ~0.6-0.9 real similarity of these two stories
    });
    prisma.signal.findMany.mockResolvedValue([
      { id: "earlier-signal", embedding: embedText(textOf(FUNDING_STORY_OUTLET_A)), capturedAt: new Date("2026-01-01") },
    ]);
    signalCollector.collectMarketSignals.mockResolvedValue([FUNDING_STORY_OUTLET_B]);

    await orchestrator.runResearch("workspace-1", "MANUAL");

    // Under the stricter configured threshold, these two near-duplicate stories no longer match.
    expect(analyst.analyze).toHaveBeenCalledTimes(1);
    const createArgs = prisma.signal.create.mock.calls[0][0];
    expect(createArgs.data.duplicateOfId).toBeUndefined();
  });

  it("scopes the recent-signal lookup to this workspace and the last 30 days", async () => {
    signalCollector.collectMarketSignals.mockResolvedValue([FUNDING_STORY_OUTLET_A]);

    await orchestrator.runResearch("workspace-42", "MANUAL");

    const findManyArgs = prisma.signal.findMany.mock.calls[0][0];
    expect(findManyArgs.where.researchRun).toEqual({ workspaceId: "workspace-42" });
    expect(findManyArgs.where.embedding).toEqual({ isEmpty: false });
    expect(findManyArgs.where.capturedAt.gte).toBeInstanceOf(Date);
  });
});
