import { ForbiddenException, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "@topwhales-op/core";
import { AuthUser } from "@/auth/decorators/current-user.decorator";
import { PostsController, CommentsController } from "./posts.controller";

function uniqueConstraintError() {
  return new Prisma.PrismaClientKnownRequestError("duplicate", { code: "P2002", clientVersion: "5.22.0" });
}

const userA: AuthUser = { userId: "user-a", workspaceId: "workspace-a", email: "a@example.com" };
const userB: AuthUser = { userId: "user-b", workspaceId: "workspace-b", email: "b@example.com" };

describe("PostsController", () => {
  let prisma: {
    communityPost: { findMany: jest.Mock; findFirst: jest.Mock; create: jest.Mock; update: jest.Mock; delete: jest.Mock };
    communityComment: { findMany: jest.Mock; create: jest.Mock };
    communityPostLike: { create: jest.Mock; deleteMany: jest.Mock };
  };
  let controller: PostsController;

  beforeEach(() => {
    prisma = {
      communityPost: { findMany: jest.fn(), findFirst: jest.fn(), create: jest.fn(), update: jest.fn(), delete: jest.fn() },
      communityComment: { findMany: jest.fn(), create: jest.fn() },
      communityPostLike: { create: jest.fn(), deleteMany: jest.fn() },
    };
    controller = new PostsController(prisma as unknown as PrismaService);
  });

  describe("list", () => {
    it("never filters by workspaceId — the feed is intentionally cross-tenant", async () => {
      prisma.communityPost.findMany.mockResolvedValue([]);

      await controller.list(userA);

      const args = prisma.communityPost.findMany.mock.calls[0][0];
      expect(args.where).toEqual({ deletedAt: null });
      expect(args.where.workspaceId).toBeUndefined();
    });

    it("maps likedByMe from the per-post likes selection and drops the raw likes array", async () => {
      prisma.communityPost.findMany.mockResolvedValue([
        { id: "post-1", body: "hi", createdAt: new Date(), author: { id: "user-b", name: "B" }, _count: { comments: 0, likes: 1 }, likes: [{ id: "like-1" }] },
        { id: "post-2", body: "yo", createdAt: new Date(), author: { id: "user-b", name: "B" }, _count: { comments: 0, likes: 0 }, likes: [] },
      ]);

      const result = await controller.list(userA);

      expect(result.items[0]).toMatchObject({ id: "post-1", likedByMe: true });
      expect(result.items[1]).toMatchObject({ id: "post-2", likedByMe: false });
      expect((result.items[0] as Record<string, unknown>).likes).toBeUndefined();
    });

    it("only selects id/name from the author relation, never full user rows", async () => {
      prisma.communityPost.findMany.mockResolvedValue([]);

      await controller.list(userA);

      const args = prisma.communityPost.findMany.mock.calls[0][0];
      expect(args.select.author).toEqual({ select: { id: true, name: true } });
    });
  });

  describe("create", () => {
    it("creates a post authored by the current user", async () => {
      prisma.communityPost.create.mockResolvedValue({ id: "post-1", body: "hello", createdAt: new Date(), author: { id: "user-a", name: "A" } });

      await controller.create({ body: "hello" }, userA);

      expect(prisma.communityPost.create).toHaveBeenCalledWith({
        data: { authorId: "user-a", body: "hello" },
        select: { id: true, body: true, createdAt: true, author: { select: { id: true, name: true } } },
      });
    });
  });

  describe("delete", () => {
    it("soft-deletes the author's own post", async () => {
      prisma.communityPost.findFirst.mockResolvedValue({ authorId: "user-a" });

      await controller.delete("post-1", userA);

      expect(prisma.communityPost.update).toHaveBeenCalledWith({ where: { id: "post-1" }, data: { deletedAt: expect.any(Date) } });
      expect(prisma.communityPost.delete).not.toHaveBeenCalled();
    });

    it("rejects deleting someone else's post with 403", async () => {
      prisma.communityPost.findFirst.mockResolvedValue({ authorId: "user-a" });

      await expect(controller.delete("post-1", userB)).rejects.toThrow(ForbiddenException);
      expect(prisma.communityPost.update).not.toHaveBeenCalled();
      expect(prisma.communityPost.delete).not.toHaveBeenCalled();
    });

    it("hard-deletes another user's post when the caller is an admin", async () => {
      const originalAdminEmails = process.env.ADMIN_EMAILS;
      process.env.ADMIN_EMAILS = "admin@example.com";
      prisma.communityPost.findFirst.mockResolvedValue({ authorId: "user-a" });

      await controller.delete("post-1", { userId: "admin-1", workspaceId: "w", email: "admin@example.com" });

      expect(prisma.communityPost.delete).toHaveBeenCalledWith({ where: { id: "post-1" } });
      expect(prisma.communityPost.update).not.toHaveBeenCalled();

      if (originalAdminEmails === undefined) delete process.env.ADMIN_EMAILS;
      else process.env.ADMIN_EMAILS = originalAdminEmails;
    });

    it("404s when the post doesn't exist or is already deleted", async () => {
      prisma.communityPost.findFirst.mockResolvedValue(null);

      await expect(controller.delete("missing", userA)).rejects.toThrow(NotFoundException);
    });
  });

  describe("like/unlike", () => {
    it("creates a like row", async () => {
      prisma.communityPost.findFirst.mockResolvedValue({ id: "post-1" });

      const result = await controller.like("post-1", userA);

      expect(prisma.communityPostLike.create).toHaveBeenCalledWith({ data: { postId: "post-1", userId: "user-a" } });
      expect(result).toEqual({ liked: true });
    });

    it("is idempotent — a duplicate like (unique constraint) does not throw", async () => {
      prisma.communityPost.findFirst.mockResolvedValue({ id: "post-1" });
      prisma.communityPostLike.create.mockRejectedValue(uniqueConstraintError());

      await expect(controller.like("post-1", userA)).resolves.toEqual({ liked: true });
    });

    it("propagates non-unique-constraint errors from like", async () => {
      prisma.communityPost.findFirst.mockResolvedValue({ id: "post-1" });
      prisma.communityPostLike.create.mockRejectedValue(new Error("db down"));

      await expect(controller.like("post-1", userA)).rejects.toThrow("db down");
    });

    it("unlike removes the like row and is idempotent by construction (deleteMany)", async () => {
      prisma.communityPostLike.deleteMany.mockResolvedValue({ count: 1 });

      const result = await controller.unlike("post-1", userA);

      expect(prisma.communityPostLike.deleteMany).toHaveBeenCalledWith({ where: { postId: "post-1", userId: "user-a" } });
      expect(result).toEqual({ liked: false });
    });
  });

  describe("comments", () => {
    it("lists comments for a post oldest-first, without leaking full author rows", async () => {
      prisma.communityComment.findMany.mockResolvedValue([]);

      await controller.listComments("post-1");

      const args = prisma.communityComment.findMany.mock.calls[0][0];
      expect(args.where).toEqual({ postId: "post-1", deletedAt: null });
      expect(args.orderBy).toEqual([{ createdAt: "asc" }, { id: "asc" }]);
      expect(args.select.author).toEqual({ select: { id: true, name: true } });
    });

    it("404s when creating a comment on a missing/deleted post", async () => {
      prisma.communityPost.findFirst.mockResolvedValue(null);

      await expect(controller.createComment("missing", { body: "hi" }, userA)).rejects.toThrow(NotFoundException);
      expect(prisma.communityComment.create).not.toHaveBeenCalled();
    });

    it("creates a comment authored by the current user", async () => {
      prisma.communityPost.findFirst.mockResolvedValue({ id: "post-1" });
      prisma.communityComment.create.mockResolvedValue({ id: "comment-1" });

      await controller.createComment("post-1", { body: "nice" }, userA);

      expect(prisma.communityComment.create).toHaveBeenCalledWith({
        data: { postId: "post-1", authorId: "user-a", body: "nice" },
        select: { id: true, body: true, createdAt: true, author: { select: { id: true, name: true } } },
      });
    });
  });
});

describe("CommentsController", () => {
  let prisma: {
    communityComment: { findFirst: jest.Mock; update: jest.Mock; delete: jest.Mock };
    communityCommentLike: { create: jest.Mock; deleteMany: jest.Mock };
  };
  let controller: CommentsController;

  beforeEach(() => {
    prisma = {
      communityComment: { findFirst: jest.fn(), update: jest.fn(), delete: jest.fn() },
      communityCommentLike: { create: jest.fn(), deleteMany: jest.fn() },
    };
    controller = new CommentsController(prisma as unknown as PrismaService);
  });

  it("soft-deletes the author's own comment", async () => {
    prisma.communityComment.findFirst.mockResolvedValue({ authorId: "user-a" });

    await controller.delete("comment-1", userA);

    expect(prisma.communityComment.update).toHaveBeenCalledWith({ where: { id: "comment-1" }, data: { deletedAt: expect.any(Date) } });
  });

  it("rejects deleting someone else's comment with 403", async () => {
    prisma.communityComment.findFirst.mockResolvedValue({ authorId: "user-a" });

    await expect(controller.delete("comment-1", userB)).rejects.toThrow(ForbiddenException);
  });

  it("likes a comment idempotently", async () => {
    prisma.communityComment.findFirst.mockResolvedValue({ id: "comment-1" });
    prisma.communityCommentLike.create.mockRejectedValue(uniqueConstraintError());

    await expect(controller.like("comment-1", userA)).resolves.toEqual({ liked: true });
  });

  it("unlikes a comment", async () => {
    prisma.communityCommentLike.deleteMany.mockResolvedValue({ count: 1 });

    await expect(controller.unlike("comment-1", userA)).resolves.toEqual({ liked: false });
  });
});
