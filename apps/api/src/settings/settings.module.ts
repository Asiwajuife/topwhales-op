import { Module } from "@nestjs/common";
import { SettingsController } from "./settings.controller";
import { WorkflowConfigController } from "./workflow-config.controller";
import { BookingLinkController } from "./booking-link.controller";

@Module({
  controllers: [SettingsController, WorkflowConfigController, BookingLinkController],
})
export class SettingsModule {}
