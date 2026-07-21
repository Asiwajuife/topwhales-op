import { Global, Module } from "@nestjs/common";
import { PrismaService } from "./prisma/prisma.service";
import { LlmClient } from "./agents/clients/llm.client";
import { SignalCollectorAgent } from "./agents/signal-collector.agent";
import { OpportunityAnalystAgent } from "./agents/opportunity-analyst.agent";
import { ScoringAgent } from "./agents/scoring.agent";
import { ServiceGeneratorAgent } from "./agents/service-generator.agent";
import { RoadmapGeneratorAgent } from "./agents/roadmap-generator.agent";
import { ResearchOrchestratorService } from "./research/research-orchestrator.service";
import { StripeClient } from "./payments/stripe.client";
import { PaymentService } from "./payments/payment.service";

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
    ResearchOrchestratorService,
    StripeClient,
    PaymentService,
  ],
  exports: [
    PrismaService,
    LlmClient,
    SignalCollectorAgent,
    OpportunityAnalystAgent,
    ScoringAgent,
    ServiceGeneratorAgent,
    RoadmapGeneratorAgent,
    ResearchOrchestratorService,
    StripeClient,
    PaymentService,
  ],
})
export class CoreModule {}
