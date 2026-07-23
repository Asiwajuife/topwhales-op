import { Module } from "@nestjs/common";
import { CoreModule } from "@topwhales-op/core";
import { ResearchQueueModule } from "@/queue/research-queue.module";
import { AuthModule } from "@/auth/auth.module";
import { ResearchModule } from "@/research/research.module";
import { OpportunitiesModule } from "@/opportunities/opportunities.module";
import { CompaniesModule } from "@/companies/companies.module";
import { SettingsModule } from "@/settings/settings.module";
import { RoadmapModule } from "@/roadmap/roadmap.module";
import { AnalyticsModule } from "@/analytics/analytics.module";
import { ReportsModule } from "@/reports/reports.module";
import { CommunityModule } from "@/community/community.module";

@Module({
  imports: [
    CoreModule,
    ResearchQueueModule,
    AuthModule,
    ResearchModule,
    OpportunitiesModule,
    CompaniesModule,
    SettingsModule,
    RoadmapModule,
    AnalyticsModule,
    ReportsModule,
    CommunityModule,
  ],
})
export class AppModule {}
