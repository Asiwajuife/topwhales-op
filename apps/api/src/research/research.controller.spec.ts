import { NotFoundException } from "@nestjs/common";
import { Queue } from "bullmq";
import { PrismaService } from "@topwhales-op/core";
import { AuthUser } from "@/auth/decorators/current-user.decorator";
import { ResearchController } from "./research.controller";

describe("ResearchController", () => {
  let prisma: {
    researchRun: {
      findMany: jest.Mock;
      findFirst: jest.Mock;
      update: jest.Mock;
    };
  };
  let queue: { add: jest.Mock };
  let controller: ResearchController;
  const user: AuthUser = { userId: "user-1", workspaceId: "workspace-1", email: "a@b.com" };

  beforeEach(() => {
    prisma = {
      researchRun: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
      },
    };
    queue = { add: jest.fn() };
    controller = new ResearchController(prisma as unknown as PrismaService, queue as unknown as Queue);
  });

  describe("listRuns", () => {
    it("excludes soft-deleted runs", async () => {
      prisma.researchRun.findMany.mockResolvedValue([]);

      await controller.listRuns(user);

      const args = prisma.researchRun.findMany.mock.calls[0][0];
      expect(args.where.deletedAt).toBeNull();
    });
  });

  describe("getRun", () => {
    it("excludes soft-deleted runs", async () => {
      prisma.researchRun.findFirst.mockResolvedValue(null);

      await controller.getRun("run-1", user);

      const args = prisma.researchRun.findFirst.mock.calls[0][0];
      expect(args.where.deletedAt).toBeNull();
    });
  });

  describe("deleteRun", () => {
    it("soft-deletes by setting deletedAt instead of removing the row", async () => {
      prisma.researchRun.findFirst.mockResolvedValue({ id: "run-1" });
      prisma.researchRun.update.mockResolvedValue({});

      const result = await controller.deleteRun("run-1", user);

      expect(prisma.researchRun.update).toHaveBeenCalledWith({
        where: { id: "run-1" },
        data: { deletedAt: expect.any(Date) },
      });
      expect(result).toEqual({ message: "Research run deleted", id: "run-1" });
    });

    it("throws when the run doesn't exist or is already deleted", async () => {
      prisma.researchRun.findFirst.mockResolvedValue(null);

      await expect(controller.deleteRun("missing", user)).rejects.toThrow(NotFoundException);
      expect(prisma.researchRun.update).not.toHaveBeenCalled();
    });
  });

  describe("restoreRun", () => {
    it("clears deletedAt for a run scoped to the workspace", async () => {
      prisma.researchRun.findFirst.mockResolvedValue({ id: "run-1" });
      prisma.researchRun.update.mockResolvedValue({});

      const result = await controller.restoreRun("run-1", user);

      expect(prisma.researchRun.update).toHaveBeenCalledWith({
        where: { id: "run-1" },
        data: { deletedAt: null },
      });
      expect(result).toEqual({ message: "Research run restored" });
    });

    it("throws when the run doesn't exist in this workspace", async () => {
      prisma.researchRun.findFirst.mockResolvedValue(null);

      await expect(controller.restoreRun("missing", user)).rejects.toThrow(NotFoundException);
      expect(prisma.researchRun.update).not.toHaveBeenCalled();
    });
  });
});
