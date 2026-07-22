import { UnauthorizedException } from "@nestjs/common";
import { PrismaService } from "@topwhales-op/core";
import { JwtStrategy, JwtPayload } from "./jwt.strategy";

describe("JwtStrategy", () => {
  let prisma: { workspaceMembership: { findUnique: jest.Mock } };
  let strategy: JwtStrategy;

  beforeEach(() => {
    prisma = { workspaceMembership: { findUnique: jest.fn() } };
    strategy = new JwtStrategy(prisma as unknown as PrismaService);
  });

  const basePayload: JwtPayload = { sub: "user-1", workspaceId: "workspace-1", email: "valid@example.com" };

  it("authenticates when the token's workspaceId matches the user's current membership", async () => {
    prisma.workspaceMembership.findUnique.mockResolvedValue({ workspaceId: "workspace-1", role: "OWNER" });

    const result = await strategy.validate(basePayload);

    expect(result).toEqual({ userId: "user-1", workspaceId: "workspace-1", email: "valid@example.com", role: "OWNER" });
  });

  it("always derives role from the current membership row, not from the token payload", async () => {
    prisma.workspaceMembership.findUnique.mockResolvedValue({ workspaceId: "workspace-1", role: "MEMBER" });

    const result = await strategy.validate(basePayload);

    expect(result.role).toBe("MEMBER");
  });

  it("rejects when the user's membership has been removed since the token was issued", async () => {
    prisma.workspaceMembership.findUnique.mockResolvedValue(null);

    await expect(strategy.validate(basePayload)).rejects.toThrow(UnauthorizedException);
  });

  it("rejects when the membership's workspaceId no longer matches the token's workspaceId", async () => {
    prisma.workspaceMembership.findUnique.mockResolvedValue({ workspaceId: "workspace-2", role: "OWNER" });

    await expect(strategy.validate(basePayload)).rejects.toThrow(UnauthorizedException);
  });

  it("rejects a special-purpose token (e.g. password-reset or workspace-invite) before ever touching the DB", async () => {
    await expect(strategy.validate({ ...basePayload, purpose: "password-reset" })).rejects.toThrow(UnauthorizedException);
    expect(prisma.workspaceMembership.findUnique).not.toHaveBeenCalled();
  });
});
