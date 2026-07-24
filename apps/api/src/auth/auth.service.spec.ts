import { BadRequestException, ConflictException, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import * as bcrypt from "bcryptjs";
import { PrismaService, MailClient, SubscriptionService } from "@topwhales-op/core";
import { AuthService } from "./auth.service";

describe("AuthService", () => {
  let prisma: {
    user: { findUnique: jest.Mock; create: jest.Mock; update: jest.Mock };
    workspace: { create: jest.Mock };
    workspaceInvite: { findUnique: jest.Mock; findFirst: jest.Mock; update: jest.Mock };
    workspaceMembership: { count: jest.Mock };
    researchSchedule: { create: jest.Mock };
  };
  let jwt: JwtService;
  let mail: jest.Mocked<Pick<MailClient, "send">>;
  let subscriptions: jest.Mocked<Pick<SubscriptionService, "isPro">>;
  let authService: AuthService;

  beforeEach(() => {
    prisma = {
      user: { findUnique: jest.fn(), create: jest.fn(), update: jest.fn() },
      workspace: { create: jest.fn() },
      workspaceInvite: { findUnique: jest.fn(), findFirst: jest.fn().mockResolvedValue(null), update: jest.fn() },
      workspaceMembership: { count: jest.fn().mockResolvedValue(0) },
      researchSchedule: { create: jest.fn() },
    };
    jwt = new JwtService({ secret: "test-secret" });
    mail = { send: jest.fn().mockResolvedValue(undefined) };
    subscriptions = { isPro: jest.fn().mockResolvedValue(false) };
    authService = new AuthService(
      prisma as unknown as PrismaService,
      jwt,
      mail as unknown as MailClient,
      subscriptions as unknown as SubscriptionService,
    );
  });

  describe("register", () => {
    it("creates a user, workspace, and schedule, and returns a signed token for a new email", async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.create.mockResolvedValue({ id: "user-1", email: "new@example.com", name: "New User" });
      prisma.workspace.create.mockResolvedValue({ id: "workspace-1" });
      prisma.researchSchedule.create.mockResolvedValue({ id: "schedule-1" });

      const result = await authService.register("new@example.com", "supersecret1", "New User");

      expect(result.userId).toBe("user-1");
      expect(result.workspaceId).toBe("workspace-1");
      expect(typeof result.accessToken).toBe("string");

      const payload = jwt.decode(result.accessToken) as Record<string, unknown>;
      expect(payload.sub).toBe("user-1");
      expect(payload.workspaceId).toBe("workspace-1");
      expect(payload.email).toBe("new@example.com");

      expect(prisma.workspace.create).toHaveBeenCalledWith({
        data: { name: "New User's Workspace", memberships: { create: { userId: "user-1", role: "OWNER" } } },
      });
      expect(prisma.researchSchedule.create).toHaveBeenCalledWith({
        data: { workspaceId: "workspace-1", cadence: "WEEKLY", enabled: true },
      });

      // password must never be persisted in plaintext
      const createArgs = prisma.user.create.mock.calls[0][0];
      expect(createArgs.data.passwordHash).not.toBe("supersecret1");
      expect(await bcrypt.compare("supersecret1", createArgs.data.passwordHash)).toBe(true);
    });

    it("rejects registration when the email is already taken", async () => {
      prisma.user.findUnique.mockResolvedValue({ id: "existing-user", email: "taken@example.com" });

      await expect(authService.register("taken@example.com", "supersecret1", "Someone")).rejects.toThrow(
        ConflictException,
      );
      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it("rejects registering directly when the email has a pending workspace invite, instead of silently creating an unrelated workspace", async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.workspaceInvite.findFirst.mockResolvedValue({ id: "invite-1", email: "invited@example.com", status: "PENDING" });

      await expect(authService.register("invited@example.com", "supersecret1", "Someone")).rejects.toThrow(ConflictException);
      expect(prisma.user.create).not.toHaveBeenCalled();
      expect(prisma.workspace.create).not.toHaveBeenCalled();
    });
  });

  describe("login", () => {
    it("returns a signed token for correct credentials", async () => {
      const passwordHash = await bcrypt.hash("correct-password", 10);
      prisma.user.findUnique.mockResolvedValue({
        id: "user-1",
        email: "valid@example.com",
        passwordHash,
        membership: { workspaceId: "workspace-1" },
      });

      const result = await authService.login("valid@example.com", "correct-password");

      expect(result.userId).toBe("user-1");
      expect(result.workspaceId).toBe("workspace-1");
      const payload = jwt.decode(result.accessToken) as Record<string, unknown>;
      expect(payload.email).toBe("valid@example.com");
    });

    it("rejects an email that isn't registered", async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(authService.login("nobody@example.com", "whatever")).rejects.toThrow(UnauthorizedException);
    });

    it("rejects a registered email with the wrong password", async () => {
      const passwordHash = await bcrypt.hash("correct-password", 10);
      prisma.user.findUnique.mockResolvedValue({
        id: "user-1",
        email: "valid@example.com",
        passwordHash,
        membership: { workspaceId: "workspace-1" },
      });

      await expect(authService.login("valid@example.com", "wrong-password")).rejects.toThrow(UnauthorizedException);
    });

    it("rejects (rather than crashing) when the user's membership has been removed", async () => {
      const passwordHash = await bcrypt.hash("correct-password", 10);
      prisma.user.findUnique.mockResolvedValue({
        id: "user-1",
        email: "valid@example.com",
        passwordHash,
        membership: null,
      });

      await expect(authService.login("valid@example.com", "correct-password")).rejects.toThrow(UnauthorizedException);
    });
  });

  describe("requestPasswordReset", () => {
    it("emails a reset link containing a token scoped to the user's current reset version", async () => {
      prisma.user.findUnique.mockResolvedValue({ id: "user-1", email: "valid@example.com", passwordResetTokenVersion: 0 });

      await authService.requestPasswordReset("valid@example.com");

      expect(mail.send).toHaveBeenCalledTimes(1);
      const emailArgs = mail.send.mock.calls[0][0];
      expect(emailArgs.to).toBe("valid@example.com");
      const tokenMatch = emailArgs.html.match(/token=([^"&\s]+)/);
      expect(tokenMatch).not.toBeNull();
      const payload = jwt.decode(tokenMatch![1]) as Record<string, unknown>;
      expect(payload.sub).toBe("user-1");
      expect(payload.purpose).toBe("password-reset");
      expect(payload.v).toBe(0);
    });

    it("does not send an email or throw when the email isn't registered (no user enumeration)", async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(authService.requestPasswordReset("nobody@example.com")).resolves.toBeUndefined();
      expect(mail.send).not.toHaveBeenCalled();
    });
  });

  describe("resetPassword", () => {
    function signResetToken(sub: string, v: number, opts?: { expiresIn?: string; purpose?: string }) {
      return jwt.sign(
        { sub, purpose: opts?.purpose ?? "password-reset", v },
        { expiresIn: opts?.expiresIn ?? "1h" },
      );
    }

    it("hashes and saves the new password, and bumps passwordResetTokenVersion", async () => {
      prisma.user.findUnique.mockResolvedValue({ id: "user-1", passwordResetTokenVersion: 0 });
      prisma.user.update.mockResolvedValue({});
      const token = signResetToken("user-1", 0);

      await authService.resetPassword(token, "new-supersecret1");

      expect(prisma.user.update).toHaveBeenCalledTimes(1);
      const updateArgs = prisma.user.update.mock.calls[0][0];
      expect(updateArgs.where).toEqual({ id: "user-1" });
      expect(updateArgs.data.passwordResetTokenVersion).toEqual({ increment: 1 });
      expect(updateArgs.data.passwordHash).not.toBe("new-supersecret1");
      expect(await bcrypt.compare("new-supersecret1", updateArgs.data.passwordHash)).toBe(true);
    });

    it("rejects a token whose version doesn't match the user's current version (already used or superseded)", async () => {
      prisma.user.findUnique.mockResolvedValue({ id: "user-1", passwordResetTokenVersion: 1 });
      const token = signResetToken("user-1", 0); // stale — user is already on version 1

      await expect(authService.resetPassword(token, "new-supersecret1")).rejects.toThrow(UnauthorizedException);
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it("rejects an expired token", async () => {
      prisma.user.findUnique.mockResolvedValue({ id: "user-1", passwordResetTokenVersion: 0 });
      const token = signResetToken("user-1", 0, { expiresIn: "-1s" });

      await expect(authService.resetPassword(token, "new-supersecret1")).rejects.toThrow(UnauthorizedException);
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it("rejects a token that isn't a password-reset token, even if validly signed", async () => {
      prisma.user.findUnique.mockResolvedValue({ id: "user-1", passwordResetTokenVersion: 0 });
      const normalAccessToken = jwt.sign({ sub: "user-1", workspaceId: "workspace-1", email: "valid@example.com" });

      await expect(authService.resetPassword(normalAccessToken, "new-supersecret1")).rejects.toThrow(UnauthorizedException);
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it("rejects a token for a user that no longer exists", async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      const token = signResetToken("deleted-user", 0);

      await expect(authService.resetPassword(token, "new-supersecret1")).rejects.toThrow(UnauthorizedException);
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it("rejects a garbage/malformed token", async () => {
      await expect(authService.resetPassword("not-a-real-token", "new-supersecret1")).rejects.toThrow(UnauthorizedException);
      expect(prisma.user.update).not.toHaveBeenCalled();
    });
  });

  describe("acceptInvite", () => {
    function signInviteToken(sub: string, opts?: { expiresIn?: string; purpose?: string }) {
      return jwt.sign({ sub, purpose: opts?.purpose ?? "workspace-invite" }, { expiresIn: opts?.expiresIn ?? "7d" });
    }

    it("creates a MEMBER account + membership for a valid pending invite, marks it accepted, and returns a token", async () => {
      prisma.workspaceInvite.findUnique.mockResolvedValue({
        id: "invite-1",
        workspaceId: "workspace-1",
        email: "invitee@example.com",
        status: "PENDING",
      });
      prisma.user.findUnique.mockResolvedValue(null); // email not already registered
      prisma.user.create.mockResolvedValue({ id: "user-2", email: "invitee@example.com" });
      prisma.workspaceInvite.update.mockResolvedValue({});
      const token = signInviteToken("invite-1");

      const result = await authService.acceptInvite(token, "Invitee Name", "supersecret1");

      expect(result.userId).toBe("user-2");
      expect(result.workspaceId).toBe("workspace-1");
      const payload = jwt.decode(result.accessToken) as Record<string, unknown>;
      expect(payload.workspaceId).toBe("workspace-1");
      expect(payload.email).toBe("invitee@example.com");

      const createArgs = prisma.user.create.mock.calls[0][0];
      expect(createArgs.data.email).toBe("invitee@example.com");
      expect(createArgs.data.membership).toEqual({ create: { workspaceId: "workspace-1", role: "MEMBER" } });
      expect(await bcrypt.compare("supersecret1", createArgs.data.passwordHash)).toBe(true);

      expect(prisma.workspaceInvite.update).toHaveBeenCalledWith({
        where: { id: "invite-1" },
        data: { status: "ACCEPTED", acceptedAt: expect.any(Date) },
      });
    });

    it("rejects an invite that's already been accepted (replay protection)", async () => {
      prisma.workspaceInvite.findUnique.mockResolvedValue({
        id: "invite-1",
        workspaceId: "workspace-1",
        email: "invitee@example.com",
        status: "ACCEPTED",
      });
      const token = signInviteToken("invite-1");

      await expect(authService.acceptInvite(token, "Invitee Name", "supersecret1")).rejects.toThrow(UnauthorizedException);
      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it("rejects when the invite no longer exists", async () => {
      prisma.workspaceInvite.findUnique.mockResolvedValue(null);
      const token = signInviteToken("deleted-invite");

      await expect(authService.acceptInvite(token, "Invitee Name", "supersecret1")).rejects.toThrow(UnauthorizedException);
      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it("rejects a token that isn't a workspace-invite token, even if validly signed", async () => {
      const normalAccessToken = jwt.sign({ sub: "user-1", workspaceId: "workspace-1", email: "valid@example.com" });

      await expect(authService.acceptInvite(normalAccessToken, "Name", "supersecret1")).rejects.toThrow(UnauthorizedException);
      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it("rejects an expired invite token", async () => {
      const token = signInviteToken("invite-1", { expiresIn: "-1s" });

      await expect(authService.acceptInvite(token, "Name", "supersecret1")).rejects.toThrow(UnauthorizedException);
      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it("rejects a garbage/malformed token", async () => {
      await expect(authService.acceptInvite("not-a-real-token", "Name", "supersecret1")).rejects.toThrow(UnauthorizedException);
      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it("rejects when the invite's email already has an account (race-condition guard)", async () => {
      prisma.workspaceInvite.findUnique.mockResolvedValue({
        id: "invite-1",
        workspaceId: "workspace-1",
        email: "invitee@example.com",
        status: "PENDING",
      });
      prisma.user.findUnique.mockResolvedValue({ id: "existing-user", email: "invitee@example.com" });
      const token = signInviteToken("invite-1");

      await expect(authService.acceptInvite(token, "Name", "supersecret1")).rejects.toThrow(BadRequestException);
      expect(prisma.user.create).not.toHaveBeenCalled();
    });
  });
});
