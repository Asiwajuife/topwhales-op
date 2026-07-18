import { ConflictException, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import * as bcrypt from "bcryptjs";
import { PrismaService } from "@topwhales-op/core";
import { AuthService } from "./auth.service";

describe("AuthService", () => {
  let prisma: {
    user: { findUnique: jest.Mock; create: jest.Mock };
    workspace: { create: jest.Mock };
    researchSchedule: { create: jest.Mock };
  };
  let jwt: JwtService;
  let authService: AuthService;

  beforeEach(() => {
    prisma = {
      user: { findUnique: jest.fn(), create: jest.fn() },
      workspace: { create: jest.fn() },
      researchSchedule: { create: jest.fn() },
    };
    jwt = new JwtService({ secret: "test-secret" });
    authService = new AuthService(prisma as unknown as PrismaService, jwt);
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
        data: { name: "New User's Workspace", ownerId: "user-1" },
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
  });

  describe("login", () => {
    it("returns a signed token for correct credentials", async () => {
      const passwordHash = await bcrypt.hash("correct-password", 10);
      prisma.user.findUnique.mockResolvedValue({
        id: "user-1",
        email: "valid@example.com",
        passwordHash,
        workspace: { id: "workspace-1" },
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
        workspace: { id: "workspace-1" },
      });

      await expect(authService.login("valid@example.com", "wrong-password")).rejects.toThrow(UnauthorizedException);
    });
  });
});
