import { CompanyMaturityAgent } from "./company-maturity.agent";
import { LlmClient } from "./clients/llm.client";
import { RawSignal } from "./sources/types";
import { CrunchbaseEnrichment } from "../enrichment/crunchbase.client";

const SIGNAL: RawSignal = {
  source: "hackernews",
  url: "https://news.ycombinator.com/item?id=1",
  title: "Acme Inc open-sources its internal ML feature store",
  content: "Acme's platform team published the tool they built to manage feature pipelines for their recommender system.",
};

function validDims(points: number[]) {
  return points.map((p, i) => ({ points: p, rationale: `Rationale ${i}` }));
}

describe("CompanyMaturityAgent", () => {
  let llm: jest.Mocked<Pick<LlmClient, "generateJson">>;
  let agent: CompanyMaturityAgent;

  beforeEach(() => {
    llm = { generateJson: jest.fn() };
    agent = new CompanyMaturityAgent(llm as unknown as LlmClient);
  });

  it("sums the 5 rubric dimensions into a 0-100 score", async () => {
    llm.generateJson.mockResolvedValue({
      summary: "Strong AI adoption with growing engineering investment.",
      rubric: validDims([16, 14, 10, 12, 18]),
    });

    const result = await agent.assess("Acme Inc", [SIGNAL]);

    expect(result.score).toBe(70);
    expect(result.rubric).toHaveLength(5);
    expect(result.summary).toBe("Strong AI adoption with growing engineering investment.");
  });

  it("always uses the fixed dimension labels, regardless of what the model returns", async () => {
    llm.generateJson.mockResolvedValue({ summary: "s", rubric: validDims([0, 0, 0, 0, 0]) });

    const result = await agent.assess("Acme Inc", [SIGNAL]);

    expect(result.rubric.map((r) => r.dimension)).toEqual([
      "AI & automation adoption evidence",
      "Technical talent signals",
      "Public engineering footprint",
      "Operational modernity vs. manual-process pain",
      "Growth & resourcing for tech investment",
    ]);
  });

  it("clamps out-of-range points into [0, maxPoints] instead of trusting the model", async () => {
    llm.generateJson.mockResolvedValue({
      summary: "s",
      rubric: [
        { points: 25, rationale: "over max" }, // should clamp to 20
        { points: -5, rationale: "negative" }, // should clamp to 0
        { points: 10, rationale: "fine" },
        { points: 10, rationale: "fine" },
        { points: 10, rationale: "fine" },
      ],
    });

    const result = await agent.assess("Acme Inc", [SIGNAL]);

    expect(result.rubric[0].points).toBe(20);
    expect(result.rubric[1].points).toBe(0);
    expect(result.score).toBe(20 + 0 + 10 + 10 + 10);
  });

  it("defaults a missing rubric entry to 0 points with a fallback rationale, instead of throwing", async () => {
    llm.generateJson.mockResolvedValue({
      summary: "s",
      rubric: validDims([10, 10, 10]), // only 3 of 5 entries returned
    });

    const result = await agent.assess("Acme Inc", [SIGNAL]);

    expect(result.rubric[3]).toMatchObject({ points: 0, rationale: "Not provided." });
    expect(result.rubric[4]).toMatchObject({ points: 0, rationale: "Not provided." });
    expect(result.score).toBe(30);
  });

  it("rounds fractional point values from the model", async () => {
    llm.generateJson.mockResolvedValue({ summary: "s", rubric: validDims([15.6, 10.4, 0, 0, 0]) });

    const result = await agent.assess("Acme Inc", [SIGNAL]);

    expect(result.rubric[0].points).toBe(16);
    expect(result.rubric[1].points).toBe(10);
  });

  it("includes Crunchbase enrichment data in the prompt when provided", async () => {
    llm.generateJson.mockResolvedValue({ summary: "s", rubric: validDims([0, 0, 0, 0, 0]) });
    const enrichment: CrunchbaseEnrichment = {
      source: "crunchbase",
      fundingTotalUsd: 5_000_000,
      employeeRange: "c_00051_00100",
      categories: ["SaaS", "Fintech"],
      shortDescription: "A fintech SaaS company.",
      fetchedAt: "2026-07-21T00:00:00.000Z",
    };

    await agent.assess("Acme Inc", [SIGNAL], enrichment);

    const promptArg = llm.generateJson.mock.calls[0][0].prompt;
    expect(promptArg).toContain("Verified company data (from Crunchbase)");
    expect(promptArg).toContain("$5,000,000");
    expect(promptArg).toContain("c_00051_00100");
    expect(promptArg).toContain("SaaS, Fintech");
  });

  it("omits the enrichment section from the prompt when no enrichment is provided", async () => {
    llm.generateJson.mockResolvedValue({ summary: "s", rubric: validDims([0, 0, 0, 0, 0]) });

    await agent.assess("Acme Inc", [SIGNAL]);

    const promptArg = llm.generateJson.mock.calls[0][0].prompt;
    expect(promptArg).not.toContain("Verified company data");
  });
});
