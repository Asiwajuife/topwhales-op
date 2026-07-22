import { Injectable } from "@nestjs/common";
import { ChatMessage, LlmClient } from "./clients/llm.client";

export interface OpportunityChatScore {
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

export interface OpportunityChatServicePackage {
  name: string;
  description: string;
  targetIndustry: string;
  pricing: string;
  pitch: string;
  deliverables: string[];
}

export interface OpportunityChatContext {
  problemSummary: string;
  businessImpact: string;
  rootCause: string;
  currentProcess: string;
  recommendedSolution: string;
  recommendedLLM: string;
  recommendedTools: string[];
  complexity: string;
  estDevTime: string;
  score: OpportunityChatScore | null;
  servicePackage: OpportunityChatServicePackage | null;
}

/** Only what's needed to ground the conversation, sent once as the system prompt on every call. */
export function buildOpportunitySystemPrompt(opportunity: OpportunityChatContext): string {
  const sections: string[] = [
    `You are answering follow-up questions about a single AI business opportunity for a solo AI agency founder. Ground every answer strictly in the record below — if something isn't covered by it, say so plainly rather than guessing. Keep answers concise and directly useful.`,
    `Problem: ${opportunity.problemSummary}`,
    `Business impact: ${opportunity.businessImpact}`,
    `Root cause: ${opportunity.rootCause}`,
    `Current manual process: ${opportunity.currentProcess}`,
    `Recommended solution: ${opportunity.recommendedSolution}`,
    `Recommended LLM: ${opportunity.recommendedLLM}`,
    `Recommended tools: ${opportunity.recommendedTools.join(", ") || "none listed"}`,
    `Complexity: ${opportunity.complexity}`,
    `Estimated dev time: ${opportunity.estDevTime}`,
  ];

  if (opportunity.score) {
    const s = opportunity.score;
    sections.push(
      `Score breakdown (0-10 each unless noted): demand ${s.demand}, competition (10=low) ${s.competition}, profitability ${s.profitability}, ease of implementation ${s.easeOfImplementation}, AI readiness ${s.aiReadiness}, recurring revenue potential ${s.recurringRevenue}, scalability ${s.scalability}, market growth ${s.marketGrowth}, urgency ${s.urgency}, sales ease ${s.salesDifficulty}. Total score: ${s.totalScore}/100.`,
    );
  }

  if (opportunity.servicePackage) {
    const p = opportunity.servicePackage;
    sections.push(
      `Sellable service package: "${p.name}" for ${p.targetIndustry}. Description: ${p.description} Pricing: ${p.pricing} Pitch: ${p.pitch} Deliverables: ${p.deliverables.join(", ") || "none listed"}.`,
    );
  }

  return sections.join("\n\n");
}

@Injectable()
export class OpportunityChatAgent {
  constructor(private readonly llm: LlmClient) {}

  /** Streams an answer grounded in the opportunity's record plus the conversation so far. History is
   *  whatever the caller passes in — this agent has no memory and persists nothing itself. */
  answer(opportunity: OpportunityChatContext, history: ChatMessage[], question: string): AsyncGenerator<string> {
    const system = buildOpportunitySystemPrompt(opportunity);
    const messages: ChatMessage[] = [...history, { role: "user", content: question }];
    return this.llm.streamChat({ system, messages });
  }
}
