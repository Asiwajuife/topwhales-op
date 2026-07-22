import { BadRequestException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { MailClient, PrismaService } from "@topwhales-op/core";
import { WorkspaceInviteService, WORKSPACE_INVITE_PURPOSE } from "./workspace-invite.service";

describe("WorkspaceInviteService", () => {
  let prisma: {
    user: { findUnique: jest.Mock };
    workspaceInvite: { findFirst: jest.Mock; create: jest.Mock; findMany: jest.Mock };
    workspace: { findUnique: jest.Mock };
  };
  let mail: jest.Mocked<Pick<MailClient, "send">>;
  let jwt: JwtService;
  let service: WorkspaceInviteService;

  beforeEach(() => {
    prisma = {
      user: { findUnique: jest.fn() },
      workspaceInvite: { findFirst: jest.fn(), create: jest.fn(), findMany: jest.fn() },
      workspace: { findUnique: jest.fn().mockResolvedValue({ id: "workspace-1", name: "Acme's Workspace" }) },
    };
    mail = { send: jest.fn().mockResolvedValue(undefined) };
    jwt = new JwtService({ secret: "test-secret" });
    service = new WorkspaceInviteService(prisma as unknown as PrismaService, mail as unknown as MailClient, jwt);
  });

  describe("createInvite", () => {
    it("rejects inviting an email that already has an account", async () => {
      prisma.user.findUnique.mockResolvedValue({ id: "existing-user", email: "taken@example.com" });

      await expect(service.createInvite("workspace-1", "taken@example.com", "owner-1")).rejects.toThrow(BadRequestException);
      expect(prisma.workspaceInvite.create).not.toHaveBeenCalled();
      expect(mail.send).not.toHaveBeenCalled();
    });

    it("creates a new PENDING invite and emails an accept link scoped to it", async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.workspaceInvite.findFirst.mockResolvedValue(null);
      prisma.workspaceInvite.create.mockResolvedValue({ id: "invite-1", workspaceId: "workspace-1", email: "new@example.com" });

      const result = await service.createInvite("workspace-1", "new@example.com", "owner-1");

      expect(result.id).toBe("invite-1");
      expect(prisma.workspaceInvite.create).toHaveBeenCalledWith({
        data: { workspaceId: "workspace-1", email: "new@example.com", invitedByUserId: "owner-1" },
      });

      expect(mail.send).toHaveBeenCalledTimes(1);
      const emailArgs = mail.send.mock.calls[0][0];
      expect(emailArgs.to).toBe("new@example.com");
      expect(emailArgs.html).toContain("Acme's Workspace");

      const tokenMatch = emailArgs.html.match(/token=([^"&\s]+)/);
      expect(tokenMatch).not.toBeNull();
      const payload = jwt.decode(tokenMatch![1]) as Record<string, unknown>;
      expect(payload.sub).toBe("invite-1");
      expect(payload.purpose).toBe(WORKSPACE_INVITE_PURPOSE);
    });

    it("reuses an existing pending invite instead of creating a duplicate row", async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.workspaceInvite.findFirst.mockResolvedValue({ id: "existing-invite", workspaceId: "workspace-1", email: "new@example.com" });

      const result = await service.createInvite("workspace-1", "new@example.com", "owner-1");

      expect(result.id).toBe("existing-invite");
      expect(prisma.workspaceInvite.create).not.toHaveBeenCalled();
      expect(mail.send).toHaveBeenCalledTimes(1);
    });
  });

  describe("listPendingInvites", () => {
    it("only returns PENDING invites for the given workspace", async () => {
      prisma.workspaceInvite.findMany.mockResolvedValue([{ id: "invite-1" }]);

      const result = await service.listPendingInvites("workspace-1");

      expect(prisma.workspaceInvite.findMany).toHaveBeenCalledWith({
        where: { workspaceId: "workspace-1", status: "PENDING" },
        orderBy: { createdAt: "desc" },
      });
      expect(result).toEqual([{ id: "invite-1" }]);
    });
  });
});
