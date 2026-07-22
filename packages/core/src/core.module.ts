import { Global, Module } from "@nestjs/common";
import { PrismaService } from "./prisma/prisma.service";
import { LlmClient } from "./agents/clients/llm.client";
import { ClaudeProvider } from "./agents/clients/providers/claude.provider";
import { OpenAiProvider } from "./agents/clients/providers/openai.provider";
import { SignalCollectorAgent } from "./agents/signal-collector.agent";
import { OpportunityAnalystAgent } from "./agents/opportunity-analyst.agent";
import { ScoringAgent } from "./agents/scoring.agent";
import { ServiceGeneratorAgent } from "./agents/service-generator.agent";
import { RoadmapGeneratorAgent } from "./agents/roadmap-generator.agent";
import { ResearchOrchestratorService } from "./research/research-orchestrator.service";

/** Shared providers used by both the API server and the worker process. */
@Global()
@Module({
  providers: [
    PrismaService,
    ClaudeProvider,
    OpenAiProvider,
    LlmClient,
    SignalCollectorAgent,
    OpportunityAnalystAgent,
    ScoringAgent,
    ServiceGeneratorAgent,
    RoadmapGeneratorAgent,
    ResearchOrchestratorService,
  ],
  exports: [
    PrismaService,
    ClaudeProvider,
    OpenAiProvider,
    LlmClient,
    SignalCollectorAgent,
    OpportunityAnalystAgent,
    ScoringAgent,
    ServiceGeneratorAgent,
    RoadmapGeneratorAgent,
    ResearchOrchestratorService,
  ],
})
export class CoreModule {}
