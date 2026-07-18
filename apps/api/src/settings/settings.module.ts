import { Module } from "@nestjs/common";
import { SettingsController } from "./settings.controller";
import { WorkflowConfigController } from "./workflow-config.controller";

@Module({
  controllers: [SettingsController, WorkflowConfigController],
})
export class SettingsModule {}
