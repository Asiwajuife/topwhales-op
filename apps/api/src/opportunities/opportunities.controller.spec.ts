import { PrismaService } from "@topwhales-op/core";
import { AuthUser } from "@/auth/decorators/current-user.decorator";
import { OpportunitiesController } from "./opportunities.controller";

describe("OpportunitiesController", () => {
  let prisma: {
    opportunity: {
      findMany: jest.Mock;
      findFirst: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
    };
  };
  let controller: OpportunitiesController;
  const user: AuthUser = { userId: "user-1", workspaceId: "workspace-1", email: "a@b.com" };

  beforeEach(() => {
    prisma = {
      opportunity: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
    };
    controller = new OpportunitiesController(prisma as unknown as PrismaService);
  });

  describe("list", () => {
    it("excludes soft-deleted opportunities", async () => {
      prisma.opportunity.findMany.mockResolvedValue([]);

      await controller.list(user);

      const args = prisma.opportunity.findMany.mock.calls[0][0];
      expect(args.where.deletedAt).toBeNull();
    });
  });

  describe("detail", () => {
    it("excludes soft-deleted opportunities", async () => {
      prisma.opportunity.findFirst.mockResolvedValue(null);

      await controller.detail("opp-1", user);

      const args = prisma.opportunity.findFirst.mock.calls[0][0];
      expect(args.where.deletedAt).toBeNull();
    });
  });

  describe("updateStatus", () => {
    it("refuses to update a soft-deleted opportunity", async () => {
      prisma.opportunity.findFirst.mockResolvedValue(null);

      const result = await controller.updateStatus("opp-1", "INTERESTED", user);

      expect(result).toBeNull();
      expect(prisma.opportunity.update).not.toHaveBeenCalled();
    });
  });

  describe("delete", () => {
    it("soft-deletes by setting deletedAt instead of removing the row", async () => {
      prisma.opportunity.findFirst.mockResolvedValue({ id: "opp-1" });
      prisma.opportunity.update.mockResolvedValue({});

      const result = await controller.delete("opp-1", user);

      expect(prisma.opportunity.update).toHaveBeenCalledWith({
        where: { id: "opp-1" },
        data: { deletedAt: expect.any(Date) },
      });
      expect(result).toEqual({ message: "Opportunity deleted", id: "opp-1" });
    });

    it("returns null when the opportunity doesn't exist or is already deleted", async () => {
      prisma.opportunity.findFirst.mockResolvedValue(null);

      const result = await controller.delete("missing", user);

      expect(result).toBeNull();
      expect(prisma.opportunity.update).not.toHaveBeenCalled();
    });
  });

  describe("bulkDelete", () => {
    it("soft-deletes only ids that exist, aren't already deleted, and belong to the workspace", async () => {
      prisma.opportunity.findMany.mockResolvedValue([{ id: "opp-1" }, { id: "opp-2" }]);
      prisma.opportunity.updateMany.mockResolvedValue({ count: 2 });

      const result = await controller.bulkDelete(["opp-1", "opp-2", "opp-3"], user);

      expect(prisma.opportunity.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ["opp-1", "opp-2"] } },
        data: { deletedAt: expect.any(Date) },
      });
      expect(result).toEqual({ message: "2 opportunities deleted", count: 2, ids: ["opp-1", "opp-2"] });
    });
  });

  describe("deleteAll", () => {
    it("soft-deletes every non-deleted opportunity in the workspace and returns their ids", async () => {
      prisma.opportunity.findMany.mockResolvedValue([{ id: "opp-1" }, { id: "opp-2" }]);
      prisma.opportunity.updateMany.mockResolvedValue({ count: 2 });

      const result = await controller.deleteAll(user);

      expect(result).toEqual({ message: "2 opportunities deleted", count: 2, ids: ["opp-1", "opp-2"] });
    });
  });

  describe("restore", () => {
    it("clears deletedAt for the given ids scoped to the workspace", async () => {
      prisma.opportunity.updateMany.mockResolvedValue({ count: 2 });

      const result = await controller.restore(["opp-1", "opp-2"], user);

      expect(prisma.opportunity.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ["opp-1", "opp-2"] }, workspaceId: "workspace-1" },
        data: { deletedAt: null },
      });
      expect(result).toEqual({ message: "2 opportunities restored", count: 2 });
    });
  });
});
