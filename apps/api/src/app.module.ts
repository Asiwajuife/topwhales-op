import { Module } from "@nestjs/common";
import { CoreModule } from "@topwhales-op/core";
import { RateLimitModule } from "@/common/rate-limit.module";
import { ResearchQueueModule } from "@/queue/research-queue.module";
import { AuthModule } from "@/auth/auth.module";
import { ResearchModule } from "@/research/research.module";
import { OpportunitiesModule } from "@/opportunities/opportunities.module";
import { CompaniesModule } from "@/companies/companies.module";
import { SettingsModule } from "@/settings/settings.module";
import { RoadmapModule } from "@/roadmap/roadmap.module";
import { AnalyticsModule } from "@/analytics/analytics.module";
import { ReportsModule } from "@/reports/reports.module";
import { WorkspaceModule } from "@/workspace/workspace.module";
import { BillingModule } from "@/billing/billing.module";

@Module({
  imports: [
    CoreModule,
    RateLimitModule,
    ResearchQueueModule,
    AuthModule,
    ResearchModule,
    OpportunitiesModule,
    CompaniesModule,
    SettingsModule,
    RoadmapModule,
    AnalyticsModule,
    ReportsModule,
    WorkspaceModule,
    BillingModule,
  ],
})
export class AppModule {}
