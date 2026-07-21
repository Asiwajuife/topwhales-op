import { ResearchOrchestratorService } from "./research-orchestrator.service";
import { PrismaService } from "../prisma/prisma.service";
import { SignalCollectorAgent } from "../agents/signal-collector.agent";
import { OpportunityAnalystAgent, OpportunityAnalysis } from "../agents/opportunity-analyst.agent";
import { ScoringAgent, OpportunityScoreResult } from "../agents/scoring.agent";
import { ServiceGeneratorAgent } from "../agents/service-generator.agent";
import { CompanyMaturityAgent, CompanyMaturityResult } from "../agents/company-maturity.agent";
import { CrunchbaseClient, CrunchbaseEnrichment } from "../enrichment/crunchbase.client";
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
    company: { findFirst: jest.Mock; update: jest.Mock; create: jest.Mock };
    workspace: { findUnique: jest.Mock };
  };
  let signalCollector: jest.Mocked<Pick<SignalCollectorAgent, "collectMarketSignals" | "collectCompanySignals">>;
  let analyst: jest.Mocked<Pick<OpportunityAnalystAgent, "analyze">>;
  let scorer: jest.Mocked<Pick<ScoringAgent, "score">>;
  let serviceGenerator: jest.Mocked<Pick<ServiceGeneratorAgent, "generate">>;
  let maturityAgent: jest.Mocked<Pick<CompanyMaturityAgent, "assess">>;
  let crunchbaseClient: jest.Mocked<Pick<CrunchbaseClient, "lookupCompany">>;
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
      company: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({ id: "company-1" }),
        update: jest.fn().mockResolvedValue({ id: "company-1" }),
      },
      workspace: { findUnique: jest.fn().mockResolvedValue({ crunchbaseApiKey: null }) },
    };
    signalCollector = {
      collectMarketSignals: jest.fn().mockResolvedValue([RAW_SIGNAL]),
      collectCompanySignals: jest.fn().mockResolvedValue([RAW_SIGNAL]),
    };
    analyst = { analyze: jest.fn() };
    scorer = { score: jest.fn() };
    serviceGenerator = { generate: jest.fn().mockResolvedValue({ name: "Onboarding Autopilot" }) };
    maturityAgent = { assess: jest.fn() };
    crunchbaseClient = { lookupCompany: jest.fn().mockResolvedValue(null) };

    orchestrator = new ResearchOrchestratorService(
      prisma as unknown as PrismaService,
      signalCollector as unknown as SignalCollectorAgent,
      analyst as unknown as OpportunityAnalystAgent,
      scorer as unknown as ScoringAgent,
      serviceGenerator as unknown as ServiceGeneratorAgent,
      maturityAgent as unknown as CompanyMaturityAgent,
      crunchbaseClient as unknown as CrunchbaseClient,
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

describe("ResearchOrchestratorService — company AI-maturity assessment", () => {
  let prisma: {
    researchRun: { create: jest.Mock; update: jest.Mock };
    workflowConfig: { findUnique: jest.Mock };
    agentLog: { create: jest.Mock; update: jest.Mock };
    signal: { create: jest.Mock };
    opportunity: { create: jest.Mock };
    company: { findFirst: jest.Mock; update: jest.Mock; create: jest.Mock };
    workspace: { findUnique: jest.Mock };
  };
  let signalCollector: jest.Mocked<Pick<SignalCollectorAgent, "collectMarketSignals" | "collectCompanySignals">>;
  let analyst: jest.Mocked<Pick<OpportunityAnalystAgent, "analyze">>;
  let scorer: jest.Mocked<Pick<ScoringAgent, "score">>;
  let serviceGenerator: jest.Mocked<Pick<ServiceGeneratorAgent, "generate">>;
  let maturityAgent: jest.Mocked<Pick<CompanyMaturityAgent, "assess">>;
  let crunchbaseClient: jest.Mocked<Pick<CrunchbaseClient, "lookupCompany">>;
  let orchestrator: ResearchOrchestratorService;

  function makeMaturityResult(score: number): CompanyMaturityResult {
    return {
      summary: "Acme actively builds internal ML tooling and is hiring aggressively for it.",
      rubric: [
        { dimension: "AI & automation adoption evidence", maxPoints: 20, points: 16, rationale: "Uses an internal ML pipeline." },
        { dimension: "Technical talent signals", maxPoints: 20, points: 14, rationale: "Multiple ML engineer job posts." },
        { dimension: "Public engineering footprint", maxPoints: 20, points: 10, rationale: "Some GitHub activity." },
        { dimension: "Operational modernity vs. manual-process pain", maxPoints: 20, points: 12, rationale: "Mixed signals." },
        { dimension: "Growth & resourcing for tech investment", maxPoints: 20, points: score - 52, rationale: "Recent funding round." },
      ],
      score,
    };
  }

  beforeEach(() => {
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
      signal: { create: jest.fn().mockResolvedValue({ id: "signal-1" }) },
      opportunity: { create: jest.fn().mockResolvedValue({ id: "opportunity-1" }) },
      company: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({ id: "company-1" }),
        update: jest.fn().mockResolvedValue({ id: "company-1" }),
      },
      workspace: { findUnique: jest.fn().mockResolvedValue({ crunchbaseApiKey: null }) },
    };
    signalCollector = {
      collectMarketSignals: jest.fn().mockResolvedValue([]),
      collectCompanySignals: jest.fn().mockResolvedValue([RAW_SIGNAL]),
    };
    analyst = { analyze: jest.fn().mockResolvedValue({ ...makeAnalysis(), isOpportunity: false }) };
    scorer = { score: jest.fn() };
    serviceGenerator = { generate: jest.fn() };
    maturityAgent = { assess: jest.fn() };
    crunchbaseClient = { lookupCompany: jest.fn().mockResolvedValue(null) };

    orchestrator = new ResearchOrchestratorService(
      prisma as unknown as PrismaService,
      signalCollector as unknown as SignalCollectorAgent,
      analyst as unknown as OpportunityAnalystAgent,
      scorer as unknown as ScoringAgent,
      serviceGenerator as unknown as ServiceGeneratorAgent,
      maturityAgent as unknown as CompanyMaturityAgent,
      crunchbaseClient as unknown as CrunchbaseClient,
    );
  });

  it("assesses AI maturity from the company's gathered signals and stores the score + rubric profile", async () => {
    maturityAgent.assess.mockResolvedValue(makeMaturityResult(65));

    await orchestrator.runResearch("workspace-1", "COMPANY_ANALYSIS", "Acme Inc");

    expect(maturityAgent.assess).toHaveBeenCalledWith("Acme Inc", [RAW_SIGNAL], null);
    const updateCalls = prisma.company.update.mock.calls.map((call) => call[0]);
    const maturityUpdate = updateCalls.find((c) => c.data.aiMaturityScore !== undefined);
    expect(maturityUpdate).toMatchObject({
      where: { id: "company-1" },
      data: {
        aiMaturityScore: 65,
        profile: {
          summary: makeMaturityResult(65).summary,
          signalsConsidered: 1,
          enrichment: null,
        },
      },
    });
    expect(maturityUpdate.data.profile.rubric).toHaveLength(5);
  });

  it("skips the Claude call and stores a null score when no signals were gathered for the company", async () => {
    signalCollector.collectCompanySignals.mockResolvedValue([]);

    await orchestrator.runResearch("workspace-1", "COMPANY_ANALYSIS", "Ghost Corp");

    expect(maturityAgent.assess).not.toHaveBeenCalled();
    const updateCalls = prisma.company.update.mock.calls.map((call) => call[0]);
    const maturityUpdate = updateCalls.find((c) => c.data.aiMaturityScore !== undefined);
    expect(maturityUpdate).toMatchObject({ where: { id: "company-1" }, data: { aiMaturityScore: null } });
  });

  it("does not fail the research run when the maturity assessment itself throws", async () => {
    maturityAgent.assess.mockRejectedValue(new Error("Claude blew up"));

    await expect(orchestrator.runResearch("workspace-1", "COMPANY_ANALYSIS", "Acme Inc")).resolves.toBe("run-1");
    expect(prisma.researchRun.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: "COMPLETED" }) }),
    );
  });

  it("does not call Crunchbase when the workspace has no crunchbaseApiKey configured", async () => {
    maturityAgent.assess.mockResolvedValue(makeMaturityResult(65));

    await orchestrator.runResearch("workspace-1", "COMPANY_ANALYSIS", "Acme Inc");

    expect(crunchbaseClient.lookupCompany).not.toHaveBeenCalled();
  });

  it("looks up Crunchbase enrichment when configured and merges it into the profile and the maturity prompt", async () => {
    const enrichment: CrunchbaseEnrichment = {
      source: "crunchbase",
      fundingTotalUsd: 5_000_000,
      employeeRange: "c_00051_00100",
      categories: ["SaaS", "Fintech"],
      shortDescription: "A fintech SaaS company.",
      fetchedAt: "2026-07-21T00:00:00.000Z",
    };
    prisma.workspace.findUnique.mockResolvedValue({ crunchbaseApiKey: "cb-key-123" });
    crunchbaseClient.lookupCompany.mockResolvedValue(enrichment);
    maturityAgent.assess.mockResolvedValue(makeMaturityResult(65));

    await orchestrator.runResearch("workspace-1", "COMPANY_ANALYSIS", "Acme Inc");

    expect(crunchbaseClient.lookupCompany).toHaveBeenCalledWith("Acme Inc", "cb-key-123");
    expect(maturityAgent.assess).toHaveBeenCalledWith("Acme Inc", [RAW_SIGNAL], enrichment);
    const updateCalls = prisma.company.update.mock.calls.map((call) => call[0]);
    const maturityUpdate = updateCalls.find((c) => c.data.aiMaturityScore !== undefined);
    expect(maturityUpdate.data.profile.enrichment).toEqual(enrichment);
  });

  it("merges a null enrichment into the profile (rather than omitting the key) when Crunchbase yields nothing", async () => {
    signalCollector.collectCompanySignals.mockResolvedValue([]);
    prisma.workspace.findUnique.mockResolvedValue({ crunchbaseApiKey: "cb-key-123" });
    crunchbaseClient.lookupCompany.mockResolvedValue(null);

    await orchestrator.runResearch("workspace-1", "COMPANY_ANALYSIS", "Ghost Corp");

    expect(crunchbaseClient.lookupCompany).toHaveBeenCalledWith("Ghost Corp", "cb-key-123");
    const updateCalls = prisma.company.update.mock.calls.map((call) => call[0]);
    const maturityUpdate = updateCalls.find((c) => c.data.aiMaturityScore !== undefined);
    expect(maturityUpdate.data.profile.enrichment).toBeNull();
  });
});
