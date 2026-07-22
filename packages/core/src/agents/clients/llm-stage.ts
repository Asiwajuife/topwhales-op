/** Identifies which pipeline stage is making an LLM call, so LlmClient can route that call to a
 *  different provider per-stage (e.g. a cheaper provider for scoring) without the agent itself
 *  knowing or caring which provider actually executes it. */
export const LLM_STAGES = {
  ANALYSIS: "analysis",
  SCORING: "scoring",
  SERVICE_PACKAGE: "servicePackage",
  ROADMAP: "roadmap",
} as const;

export type LlmStage = (typeof LLM_STAGES)[keyof typeof LLM_STAGES];

/** "servicePackage" -> "LLM_STAGE_SERVICE_PACKAGE_PROVIDER" */
export function stageProviderEnvVar(stage: string): string {
  const screamingSnakeCase = stage.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toUpperCase();
  return `LLM_STAGE_${screamingSnakeCase}_PROVIDER`;
}
