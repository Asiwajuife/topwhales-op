import { createParamDecorator, ExecutionContext } from "@nestjs/common";
import { WorkspaceRole } from "@prisma/client";

export interface AuthUser {
  userId: string;
  workspaceId: string;
  email: string;
  role: WorkspaceRole;
}

export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): AuthUser => {
  const request = ctx.switchToHttp().getRequest();
  return request.user;
});
