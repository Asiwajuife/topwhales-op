import { Injectable } from "@nestjs/common";
import { LlmClient } from "./clients/llm.client";
import { LLM_STAGES } from "./clients/llm-stage";
import { OpportunityAnalysis } from "./opportunity-analyst.agent";

export interface OpportunityScoreResult {
  demand: number;
  competition: number;
  profitability: number;
  easeOfImplementation: number;
  aiReadiness: number;
  recurringRevenue: number;
  scalability: number;
  marketGrowth: number;
  urgency: number;
  salesDifficulty: number;
  totalScore: number;
}

const SYSTEM_PROMPT = `You are scoring AI business opportunities for a solo AI agency founder deciding what to build and sell next.

Score the given opportunity on each dimension from 0-10 (10 = best for the agency):
- demand: how many businesses likely have this problem
- competition: 10 = low competition, 0 = saturated
- profitability: potential margin/price ceiling
- easeOfImplementation: 10 = easy to build, 0 = very hard
- aiReadiness: 10 = current LLMs/tools can solve this well today
- recurringRevenue: potential for ongoing retainer/subscription revenue
- scalability: 10 = solution is repeatable across many clients with little customization
- marketGrowth: 10 = the underlying industry/market is growing fast
- urgency: 10 = business pain is acute and needs solving now
- salesDifficulty: 10 = easy to sell/pitch, 0 = very hard

Respond with ONLY a JSON object:
{
  "demand": number, "competition": number, "profitability": number, "easeOfImplementation": number,
  "aiReadiness": number, "recurringRevenue": number, "scalability": number, "marketGrowth": number,
  "urgency": number, "salesDifficulty": number
}`;

@Injectable()
export class ScoringAgent {
  constructor(private readonly llm: LlmClient) {}

  async score(analysis: OpportunityAnalysis): Promise<OpportunityScoreResult> {
    const dims = await this.llm.generateJson<Omit<OpportunityScoreResult, "totalScore">>({
      system: SYSTEM_PROMPT,
      prompt: JSON.stringify(analysis),
      maxTokens: 512,
      stage: LLM_STAGES.SCORING,
    });

    const totalScore = Object.values(dims).reduce((sum, v) => sum + v, 0);
    return { ...dims, totalScore };
  }
}
