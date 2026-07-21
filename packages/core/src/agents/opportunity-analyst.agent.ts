import { Injectable } from "@nestjs/common";
import { LlmClient, LlmUsage } from "./clients/llm.client";
import { RawSignal } from "./sources/types";

export interface OpportunityAnalysis {
  isOpportunity: boolean;
  problemSummary: string;
  businessImpact: string;
  rootCause: string;
  currentProcess: string;
  recommendedSolution: string;
  recommendedLLM: string;
  recommendedTools: string[];
  complexity: "low" | "medium" | "high";
  estDevTime: string;
}

const SYSTEM_PROMPT = `You are a senior AI solutions consultant scanning real-world signals (news, forum posts, job-related discussions, GitHub issues) to find businesses with problems that AI/automation can solve.

Given one raw signal, decide if it describes a genuine, specific business problem suitable for an AI agency to pitch a solution for. Reject vague, unrelated, or purely informational content (e.g. generic news, opinion pieces with no concrete operational problem).

Respond with ONLY a JSON object, no prose, matching this shape:
{
  "isOpportunity": boolean,
  "problemSummary": string,
  "businessImpact": string,
  "rootCause": string,
  "currentProcess": string,
  "recommendedSolution": string,
  "recommendedLLM": string,
  "recommendedTools": string[],
  "complexity": "low" | "medium" | "high",
  "estDevTime": string
}
If isOpportunity is false, the other fields may be short placeholders.`;

@Injectable()
export class OpportunityAnalystAgent {
  constructor(private readonly llm: LlmClient) {}

  async analyze(signal: RawSignal, onRetry?: () => void, onUsage?: (usage: LlmUsage) => void): Promise<OpportunityAnalysis> {
    return this.llm.generateJson<OpportunityAnalysis>({
      system: SYSTEM_PROMPT,
      prompt: `Source: ${signal.source}\nURL: ${signal.url}\nTitle: ${signal.title}\nContent: ${signal.content.slice(0, 4000)}`,
      maxTokens: 1024,
      label: "OpportunityAnalystAgent.analyze",
      onRetry,
      onUsage,
    });
  }
}
