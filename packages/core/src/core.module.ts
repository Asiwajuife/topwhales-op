import { Global, Module } from "@nestjs/common";
import { PrismaService } from "./prisma/prisma.service";
import { LlmClient } from "./agents/clients/llm.client";
import { SignalCollectorAgent } from "./agents/signal-collector.agent";
import { OpportunityAnalystAgent } from "./agents/opportunity-analyst.agent";
import { ScoringAgent } from "./agents/scoring.agent";
import { ServiceGeneratorAgent } from "./agents/service-generator.agent";
import { RoadmapGeneratorAgent } from "./agents/roadmap-generator.agent";
import { CompanyMaturityAgent } from "./agents/company-maturity.agent";
import { ResearchOrchestratorService } from "./research/research-orchestrator.service";
import { CrunchbaseClient } from "./enrichment/crunchbase.client";

/** Shared providers used by both the API server and the worker process. */
@Global()
@Module({
  providers: [
    PrismaService,
    LlmClient,
    SignalCollectorAgent,
    OpportunityAnalystAgent,
    ScoringAgent,
    ServiceGeneratorAgent,
    RoadmapGeneratorAgent,
    CompanyMaturityAgent,
    ResearchOrchestratorService,
    CrunchbaseClient,
  ],
  exports: [
    PrismaService,
    LlmClient,
    SignalCollectorAgent,
    OpportunityAnalystAgent,
    ScoringAgent,
    ServiceGeneratorAgent,
    RoadmapGeneratorAgent,
    CompanyMaturityAgent,
    ResearchOrchestratorService,
    CrunchbaseClient,
  ],
})
export class CoreModule {}
