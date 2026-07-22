import { Injectable } from "@nestjs/common";
import { LlmClient } from "./clients/llm.client";
import { LLM_STAGES } from "./clients/llm-stage";
import { OpportunityAnalysis } from "./opportunity-analyst.agent";

export type ResourceTypeName = "ARTICLE" | "DOCUMENTATION" | "COURSE" | "TUTORIAL" | "YOUTUBE";

export interface RoadmapResourceResult {
  title: string;
  type: ResourceTypeName;
  searchQuery: string;
}

export interface RoadmapMilestoneResult {
  title: string;
  description: string;
  estimatedTime: string;
  exercises: string[];
  resources: RoadmapResourceResult[];
}

export interface RoadmapGenerationResult {
  overallSummary: string;
  estimatedTimeToProficiency: string;
  monetizationGuidance: string;
  careerPaths: string[];
  businessIdeas: string[];
  milestones: RoadmapMilestoneResult[];
  overallResources: RoadmapResourceResult[];
}

const TYPE_SEARCH_HINT: Record<ResourceTypeName, string> = {
  ARTICLE: "article",
  DOCUMENTATION: "documentation",
  COURSE: "free course",
  TUTORIAL: "tutorial",
  YOUTUBE: "tutorial",
};

export function buildResourceUrl(type: ResourceTypeName, searchQuery: string): string {
  if (type === "YOUTUBE") {
    return `https://www.youtube.com/results?search_query=${encodeURIComponent(`${searchQuery} ${TYPE_SEARCH_HINT[type]}`)}`;
  }
  return `https://www.google.com/search?q=${encodeURIComponent(`${searchQuery} ${TYPE_SEARCH_HINT[type]}`)}`;
}

const SYSTEM_PROMPT = `You are a learning-path designer for an AI agency opportunity platform. Given a specific AI business opportunity (the problem, recommended solution, recommended LLM/tools, and complexity), produce a complete beginner-to-advanced learning roadmap that lets someone acquire the skills needed to actually build and sell this solution, plus guidance on monetizing those skills.

CRITICAL: Never invent or output a specific URL, video ID, or article link. For every resource, output only a short descriptive "searchQuery" phrase (e.g. "RAG fundamentals with LangChain") and a "title" (a human-readable label for that resource) and a "type". The platform builds the actual search-engine link from your searchQuery — you must not fabricate a direct link yourself.

Respond with ONLY a JSON object matching this shape:
{
  "overallSummary": string,
  "estimatedTimeToProficiency": string,
  "monetizationGuidance": string,
  "careerPaths": string[],
  "businessIdeas": string[],
  "milestones": [
    {
      "title": string,
      "description": string,
      "estimatedTime": string,
      "exercises": string[],
      "resources": [{ "title": string, "type": "ARTICLE"|"DOCUMENTATION"|"COURSE"|"TUTORIAL"|"YOUTUBE", "searchQuery": string }]
    }
  ],
  "overallResources": [{ "title": string, "type": "ARTICLE"|"DOCUMENTATION"|"COURSE"|"TUTORIAL"|"YOUTUBE", "searchQuery": string }]
}
Produce 4-7 milestones ordered beginner to advanced, each with 1-3 practical exercises/projects and 2-4 resources. monetizationGuidance should cover how to apply the skill in real client work. careerPaths and businessIdeas should each list 2-5 concrete, specific items (not generic platitudes).`;

@Injectable()
export class RoadmapGeneratorAgent {
  constructor(private readonly llm: LlmClient) {}

  async generate(analysis: OpportunityAnalysis): Promise<RoadmapGenerationResult> {
    return this.llm.generateJson<RoadmapGenerationResult>({
      system: SYSTEM_PROMPT,
      prompt: JSON.stringify(analysis),
      maxTokens: 4096,
      stage: LLM_STAGES.ROADMAP,
    });
  }
}
