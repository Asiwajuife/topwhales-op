import { stageProviderEnvVar, LLM_STAGES } from "./llm-stage";

describe("stageProviderEnvVar", () => {
  it("converts a simple lowercase stage name to its env var", () => {
    expect(stageProviderEnvVar("scoring")).toBe("LLM_STAGE_SCORING_PROVIDER");
    expect(stageProviderEnvVar("analysis")).toBe("LLM_STAGE_ANALYSIS_PROVIDER");
    expect(stageProviderEnvVar("roadmap")).toBe("LLM_STAGE_ROADMAP_PROVIDER");
  });

  it("converts a camelCase stage name to screaming snake case", () => {
    expect(stageProviderEnvVar("servicePackage")).toBe("LLM_STAGE_SERVICE_PACKAGE_PROVIDER");
  });

  it("produces the expected env var name for every defined stage constant", () => {
    expect(stageProviderEnvVar(LLM_STAGES.ANALYSIS)).toBe("LLM_STAGE_ANALYSIS_PROVIDER");
    expect(stageProviderEnvVar(LLM_STAGES.SCORING)).toBe("LLM_STAGE_SCORING_PROVIDER");
    expect(stageProviderEnvVar(LLM_STAGES.SERVICE_PACKAGE)).toBe("LLM_STAGE_SERVICE_PACKAGE_PROVIDER");
    expect(stageProviderEnvVar(LLM_STAGES.ROADMAP)).toBe("LLM_STAGE_ROADMAP_PROVIDER");
  });
});
