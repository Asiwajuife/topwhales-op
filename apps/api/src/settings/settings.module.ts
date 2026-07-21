import { Module } from "@nestjs/common";
import { SettingsController } from "./settings.controller";
import { WorkflowConfigController } from "./workflow-config.controller";
import { OpportunityWebhookController } from "./opportunity-webhook.controller";

@Module({
  controllers: [SettingsController, WorkflowConfigController, OpportunityWebhookController],
})
export class SettingsModule {}
