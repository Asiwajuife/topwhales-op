import { Module } from "@nestjs/common";
import { SettingsController } from "./settings.controller";
import { WorkflowConfigController } from "./workflow-config.controller";
import { ScoreAlertConfigController } from "./score-alert-config.controller";

@Module({
  controllers: [SettingsController, WorkflowConfigController, ScoreAlertConfigController],
})
export class SettingsModule {}
