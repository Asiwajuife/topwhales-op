import { Injectable } from "@nestjs/common";
import { LlmClient } from "./clients/llm.client";
import { RawSignal } from "./sources/types";
import { CrunchbaseEnrichment } from "../enrichment/crunchbase.client";

export interface MaturityRubricDimension {
  dimension: string;
  maxPoints: number;
  points: number;
  rationale: string;
}

export interface CompanyMaturityResult {
  summary: string;
  rubric: MaturityRubricDimension[];
  score: number;
}

/**
 * Five equally-weighted (0-20) dimensions summing to a 0-100 AI-maturity score. Kept as a fixed
 * list (rather than trusting the model to invent its own dimensions) so the rubric is stable and
 * comparable across companies/runs — the model only supplies points + rationale per dimension.
 */
const RUBRIC_DIMENSIONS = [
  { dimension: "AI & automation adoption evidence", maxPoints: 20 },
  { dimension: "Technical talent signals", maxPoints: 20 },
  { dimension: "Public engineering footprint", maxPoints: 20 },
  { dimension: "Operational modernity vs. manual-process pain", maxPoints: 20 },
  { dimension: "Growth & resourcing for tech investment", maxPoints: 20 },
] as const;

const SYSTEM_PROMPT = `You are assessing a company's AI/automation maturity for an AI agency deciding how to pitch them, based only on the public signals gathered about the company (news, forum posts, GitHub activity, etc).

Score the company using EXACTLY this rubric — 5 dimensions worth 20 points each, for a 0-100 total:
1. AI & automation adoption evidence (0-20): signals showing the company already uses/builds AI, ML, or automation tooling.
2. Technical talent signals (0-20): evidence of engineering/data/ML hiring, technical leadership, or engineering culture.
3. Public engineering footprint (0-20): GitHub activity, technical blog posts, published tools, conference talks.
4. Operational modernity vs. manual-process pain (0-20): modern tooling/workflows score high; manual/legacy processes or explicit operational pain score low.
5. Growth & resourcing for tech investment (0-20): funding, headcount growth, or market momentum suggesting budget/appetite for AI initiatives.

If the signals provide little or no evidence for a dimension, award low points and say so plainly in the rationale rather than guessing.

If verified company data (funding total, employee count, categories) is provided below, treat it as strong, reliable evidence for dimension 5 in particular — prefer it over guessing from inferred signals when the two disagree.

Respond with ONLY a JSON object:
{
  "summary": string (2-3 sentences, overall AI-maturity narrative),
  "rubric": [
    { "points": number, "rationale": string },
    ... exactly 5 entries, in the same order as the dimensions listed above, "points" between 0 and 20
  ]
}`;

@Injectable()
export class CompanyMaturityAgent {
  constructor(private readonly llm: LlmClient) {}

  async assess(companyName: string, signals: RawSignal[], enrichment?: CrunchbaseEnrichment | null): Promise<CompanyMaturityResult> {
    const signalText = signals
      .map((s, i) => `[${i + 1}] (${s.source}) ${s.title}\n${s.content.slice(0, 800)}`)
      .join("\n\n")
      .slice(0, 12000);

    const enrichmentText = enrichment
      ? `\n\nVerified company data (from Crunchbase):\n- Total funding raised: ${
          enrichment.fundingTotalUsd != null ? `$${enrichment.fundingTotalUsd.toLocaleString()}` : "unknown"
        }\n- Employee count range: ${enrichment.employeeRange ?? "unknown"}\n- Categories: ${
          enrichment.categories.join(", ") || "unknown"
        }\n- Description: ${enrichment.shortDescription ?? "none"}`
      : "";

    const result = await this.llm.generateJson<{
      summary: string;
      rubric: { points: number; rationale: string }[];
    }>({
      system: SYSTEM_PROMPT,
      prompt: `Company: ${companyName}\n\nSignals (${signals.length}):\n${signalText}${enrichmentText}`,
      maxTokens: 1024,
    });

    const rubric: MaturityRubricDimension[] = RUBRIC_DIMENSIONS.map((d, i) => {
      const entry = result.rubric?.[i];
      const points = Math.max(0, Math.min(d.maxPoints, Math.round(entry?.points ?? 0)));
      return { dimension: d.dimension, maxPoints: d.maxPoints, points, rationale: entry?.rationale ?? "Not provided." };
    });

    const score = rubric.reduce((sum, r) => sum + r.points, 0);
    return { summary: result.summary, rubric, score };
  }
}
