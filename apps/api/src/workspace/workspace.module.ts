import { Module } from "@nestjs/common";
import { AuthModule } from "@/auth/auth.module";
import { WorkspaceMembersController } from "./workspace-members.controller";
import { WorkspaceInvitesController } from "./workspace-invites.controller";
import { WorkspaceInviteService } from "./workspace-invite.service";

@Module({
  imports: [AuthModule],
  controllers: [WorkspaceMembersController, WorkspaceInvitesController],
  providers: [WorkspaceInviteService],
})
export class WorkspaceModule {}
