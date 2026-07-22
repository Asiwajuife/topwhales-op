import { OpportunityChatAgent, OpportunityChatContext, buildOpportunitySystemPrompt } from "./opportunity-chat.agent";
import { ChatMessage, LlmClient, LlmStreamOptions } from "./clients/llm.client";

function makeContext(overrides: Partial<OpportunityChatContext> = {}): OpportunityChatContext {
  return {
    problemSummary: "Manual invoice reconciliation",
    businessImpact: "15 hours/week lost",
    rootCause: "No integration between the billing tool and the ERP",
    currentProcess: "Finance re-enters every invoice by hand",
    recommendedSolution: "Automated invoice-to-ERP sync",
    recommendedLLM: "claude-sonnet-5",
    recommendedTools: ["Zapier"],
    complexity: "low",
    estDevTime: "2 weeks",
    score: {
      demand: 8,
      competition: 7,
      profitability: 8,
      easeOfImplementation: 6,
      aiReadiness: 9,
      recurringRevenue: 7,
      scalability: 8,
      marketGrowth: 6,
      urgency: 7,
      salesDifficulty: 5,
      totalScore: 71,
    },
    servicePackage: {
      name: "Invoice Autopilot",
      description: "Automates invoice entry",
      targetIndustry: "finance",
      pricing: "$5,000 one-time",
      pitch: "Stop re-typing invoices by hand",
      deliverables: ["Integration", "Dashboard"],
    },
    ...overrides,
  };
}

describe("buildOpportunitySystemPrompt", () => {
  it("includes every core field of the opportunity record", () => {
    const prompt = buildOpportunitySystemPrompt(makeContext());

    expect(prompt).toContain("Manual invoice reconciliation");
    expect(prompt).toContain("15 hours/week lost");
    expect(prompt).toContain("No integration between the billing tool and the ERP");
    expect(prompt).toContain("Finance re-enters every invoice by hand");
    expect(prompt).toContain("Automated invoice-to-ERP sync");
    expect(prompt).toContain("claude-sonnet-5");
    expect(prompt).toContain("Zapier");
    expect(prompt).toContain("low");
    expect(prompt).toContain("2 weeks");
  });

  it("includes the full score breakdown and total when a score is present", () => {
    const prompt = buildOpportunitySystemPrompt(makeContext());

    expect(prompt).toContain("demand 8");
    expect(prompt).toContain("competition (10=low) 7");
    expect(prompt).toContain("Total score: 71/100");
  });

  it("omits the score section entirely when there is no score", () => {
    const prompt = buildOpportunitySystemPrompt(makeContext({ score: null }));

    expect(prompt).not.toContain("Score breakdown");
    expect(prompt).not.toContain("Total score");
  });

  it("includes the service package's name, pricing, pitch, and deliverables when present", () => {
    const prompt = buildOpportunitySystemPrompt(makeContext());

    expect(prompt).toContain("Invoice Autopilot");
    expect(prompt).toContain("$5,000 one-time");
    expect(prompt).toContain("Stop re-typing invoices by hand");
    expect(prompt).toContain("Integration, Dashboard");
  });

  it("omits the service package section entirely when there is none", () => {
    const prompt = buildOpportunitySystemPrompt(makeContext({ servicePackage: null }));

    expect(prompt).not.toContain("Sellable service package");
  });

  it("instructs the model to stay grounded in the record rather than guessing", () => {
    const prompt = buildOpportunitySystemPrompt(makeContext());

    expect(prompt.toLowerCase()).toContain("ground");
  });
});

describe("OpportunityChatAgent", () => {
  let llm: jest.Mocked<Pick<LlmClient, "streamChat">>;
  let agent: OpportunityChatAgent;

  beforeEach(() => {
    llm = { streamChat: jest.fn() };
    agent = new OpportunityChatAgent(llm as unknown as LlmClient);
  });

  async function collect(gen: AsyncGenerator<string>): Promise<string> {
    let result = "";
    for await (const chunk of gen) result += chunk;
    return result;
  }

  it("passes the opportunity-grounded system prompt and appends the question to history", async () => {
    llm.streamChat.mockImplementation(async function* () {
      yield "It's ";
      yield "low ";
      yield "competition.";
    });
    const history: ChatMessage[] = [{ role: "user", content: "What industry is this for?" }, { role: "assistant", content: "Finance." }];

    const text = await collect(agent.answer(makeContext(), history, "Why is competition scored 7?"));

    expect(text).toBe("It's low competition.");
    expect(llm.streamChat).toHaveBeenCalledTimes(1);
    const callArgs = llm.streamChat.mock.calls[0][0] as LlmStreamOptions;
    expect(callArgs.system).toContain("Manual invoice reconciliation");
    expect(callArgs.messages).toEqual([...history, { role: "user", content: "Why is competition scored 7?" }]);
  });

  it("works with empty history for the first question", async () => {
    llm.streamChat.mockImplementation(async function* () {
      yield "Sure.";
    });

    await collect(agent.answer(makeContext(), [], "What's the pricing?"));

    const callArgs = llm.streamChat.mock.calls[0][0] as LlmStreamOptions;
    expect(callArgs.messages).toEqual([{ role: "user", content: "What's the pricing?" }]);
  });

  it("propagates a streaming failure to the caller instead of swallowing it", async () => {
    llm.streamChat.mockImplementation(async function* () {
      yield "partial";
      throw new Error("stream broke");
    });

    await expect(collect(agent.answer(makeContext(), [], "question"))).rejects.toThrow("stream broke");
  });
});
