import { Injectable } from "@nestjs/common";
import { LlmClient } from "./clients/llm.client";
import { LLM_STAGES } from "./clients/llm-stage";
import { OpportunityAnalysis } from "./opportunity-analyst.agent";

export interface ServicePackageResult {
  name: string;
  description: string;
  targetIndustry: string;
  pricing: string;
  pitch: string;
  coldEmail: string;
  deliverables: string[];
}

const SYSTEM_PROMPT = `You are a sales-focused AI agency strategist. Turn the given AI opportunity analysis into a sellable, packaged agency service.

Respond with ONLY a JSON object:
{
  "name": string,
  "description": string,
  "targetIndustry": string,
  "pricing": string,
  "pitch": string,
  "coldEmail": string,
  "deliverables": string[]
}
The pricing should include both a one-time build fee range and a monthly retainer range in USD. The coldEmail should be a short, specific, non-generic outreach email (under 150 words) referencing the exact problem.`;

@Injectable()
export class ServiceGeneratorAgent {
  constructor(private readonly llm: LlmClient) {}

  async generate(analysis: OpportunityAnalysis): Promise<ServicePackageResult> {
    return this.llm.generateJson<ServicePackageResult>({
      system: SYSTEM_PROMPT,
      prompt: JSON.stringify(analysis),
      maxTokens: 1024,
      stage: LLM_STAGES.SERVICE_PACKAGE,
    });
  }
}
