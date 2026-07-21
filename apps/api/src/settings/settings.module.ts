import { Module } from "@nestjs/common";
import { SettingsController } from "./settings.controller";
import { WorkflowConfigController } from "./workflow-config.controller";
import { CompanyEnrichmentController } from "./company-enrichment.controller";

@Module({
  controllers: [SettingsController, WorkflowConfigController, CompanyEnrichmentController],
})
export class SettingsModule {}
