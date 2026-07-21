import { Global, Module } from "@nestjs/common";
import { PrismaService } from "./prisma/prisma.service";
import { LlmClient } from "./agents/clients/llm.client";
import { MailClient } from "./mail/mail.client";
import { SignalCollectorAgent } from "./agents/signal-collector.agent";
import { OpportunityAnalystAgent } from "./agents/opportunity-analyst.agent";
import { ScoringAgent } from "./agents/scoring.agent";
import { ServiceGeneratorAgent } from "./agents/service-generator.agent";
import { RoadmapGeneratorAgent } from "./agents/roadmap-generator.agent";
import { ResearchOrchestratorService } from "./research/research-orchestrator.service";
import { ScoreAlertService } from "./notifications/score-alert.service";

/** Shared providers used by both the API server and the worker process. */
@Global()
@Module({
  providers: [
    PrismaService,
    LlmClient,
    MailClient,
    SignalCollectorAgent,
    OpportunityAnalystAgent,
    ScoringAgent,
    ServiceGeneratorAgent,
    RoadmapGeneratorAgent,
    ScoreAlertService,
    ResearchOrchestratorService,
  ],
  exports: [
    PrismaService,
    LlmClient,
    MailClient,
    SignalCollectorAgent,
    OpportunityAnalystAgent,
    ScoringAgent,
    ServiceGeneratorAgent,
    RoadmapGeneratorAgent,
    ScoreAlertService,
    ResearchOrchestratorService,
  ],
})
export class CoreModule {}
