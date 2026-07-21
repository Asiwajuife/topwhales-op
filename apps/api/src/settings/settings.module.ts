import { Module } from "@nestjs/common";
import { SettingsController } from "./settings.controller";
import { WorkflowConfigController } from "./workflow-config.controller";
import { ReportDeliveryController } from "./report-delivery.controller";

@Module({
  controllers: [SettingsController, WorkflowConfigController, ReportDeliveryController],
})
export class SettingsModule {}
