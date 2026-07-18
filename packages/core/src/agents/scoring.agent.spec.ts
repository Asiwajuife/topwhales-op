import { ScoringAgent } from "./scoring.agent";
import { LlmClient } from "./clients/llm.client";
import { OpportunityAnalysis } from "./opportunity-analyst.agent";

function makeAnalysis(): OpportunityAnalysis {
  return {
    isOpportunity: true,
    problemSummary: "Manual invoice reconciliation",
    businessImpact: "10 hours/week lost to manual data entry",
    rootCause: "No integration between billing and accounting systems",
    currentProcess: "Finance team re-types invoices into spreadsheets",
    recommendedSolution: "Automated invoice-matching pipeline",
    recommendedLLM: "claude-sonnet-5",
    recommendedTools: ["Zapier", "QuickBooks API"],
    complexity: "medium",
    estDevTime: "3 weeks",
  };
}

describe("ScoringAgent", () => {
  let llm: jest.Mocked<Pick<LlmClient, "generateJson">>;
  let agent: ScoringAgent;

  beforeEach(() => {
    llm = { generateJson: jest.fn() };
    agent = new ScoringAgent(llm as unknown as LlmClient);
  });

  it("sums all 10 dimension scores into totalScore", async () => {
    const dims = {
      demand: 8,
      competition: 6,
      profitability: 7,
      easeOfImplementation: 5,
      aiReadiness: 9,
      recurringRevenue: 6,
      scalability: 7,
      marketGrowth: 8,
      urgency: 6,
      salesDifficulty: 4,
    };
    llm.generateJson.mockResolvedValue(dims);

    const result = await agent.score(makeAnalysis());

    expect(result.totalScore).toBe(66);
    expect(result).toMatchObject(dims);
  });

  it("sums to 0 when every dimension is 0", async () => {
    const dims = {
      demand: 0,
      competition: 0,
      profitability: 0,
      easeOfImplementation: 0,
      aiReadiness: 0,
      recurringRevenue: 0,
      scalability: 0,
      marketGrowth: 0,
      urgency: 0,
      salesDifficulty: 0,
    };
    llm.generateJson.mockResolvedValue(dims);

    const result = await agent.score(makeAnalysis());

    expect(result.totalScore).toBe(0);
  });

  it("sums to 100 when every dimension is maxed at 10", async () => {
    const dims = {
      demand: 10,
      competition: 10,
      profitability: 10,
      easeOfImplementation: 10,
      aiReadiness: 10,
      recurringRevenue: 10,
      scalability: 10,
      marketGrowth: 10,
      urgency: 10,
      salesDifficulty: 10,
    };
    llm.generateJson.mockResolvedValue(dims);

    const result = await agent.score(makeAnalysis());

    expect(result.totalScore).toBe(100);
  });

  // NOTE: these next two tests document REAL, currently-unhandled behavior in
  // ScoringAgent.score() — there is no validation of the LLM's JSON shape before
  // it's summed. They're written to characterize what happens today, not to
  // assert that it's correct. See the chat write-up for the recommended fix.

  it("[gap] silently produces an incomplete total when the LLM response is missing a dimension, instead of erroring", async () => {
    const partial = {
      demand: 8,
      competition: 6,
      profitability: 7,
      easeOfImplementation: 5,
      aiReadiness: 9,
      recurringRevenue: 6,
      scalability: 7,
      marketGrowth: 8,
      urgency: 6,
      // salesDifficulty intentionally omitted, simulating a partial LLM response
    };
    llm.generateJson.mockResolvedValue(partial as any);

    const result = await agent.score(makeAnalysis());

    // Missing dimension is silently excluded from the sum rather than causing
    // an error or being defaulted to 0 explicitly — total is short, not flagged.
    expect(result.totalScore).toBe(62);
    expect((result as any).salesDifficulty).toBeUndefined();
  });

  it("[gap] corrupts totalScore via string concatenation when the LLM returns a numeric string instead of a number", async () => {
    const malformed = {
      demand: 8,
      competition: 6,
      profitability: "7", // LLM returned a numeric string instead of a number
      easeOfImplementation: 5,
      aiReadiness: 9,
      recurringRevenue: 6,
      scalability: 7,
      marketGrowth: 8,
      urgency: 6,
      salesDifficulty: 4,
    };
    llm.generateJson.mockResolvedValue(malformed as any);

    const result = await agent.score(makeAnalysis());

    // Once Array.reduce's accumulator hits a string operand, every subsequent
    // "+" becomes string concatenation instead of arithmetic addition — the
    // total ends up as a garbled, non-numeric string rather than a score.
    expect(typeof result.totalScore).toBe("string");
    expect(result.totalScore).toBe("1475967864");
  });
});
