// Community is intentionally cross-tenant — do NOT add a workspaceId filter,
// and never `include` (only `select: { id, name }`) the author relation, since
// that would leak email/passwordHash to every other workspace.
import { Body, Controller, Delete, Get, NotFoundException, Param, Post, Query, UseGuards } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { Prisma } from "@prisma/client";
import { PrismaService } from "@topwhales-op/core";
import { JwtAuthGuard } from "@/auth/guards/jwt-auth.guard";
import { CurrentUser, AuthUser } from "@/auth/decorators/current-user.decorator";
import { CreateCommentDto, CreatePostDto } from "./dto/community.dto";
import { UserThrottlerGuard } from "./common/user-throttler.guard";
import { resolveDeleteMode } from "./common/community-admin.util";
import { clampLimit, paginateByCursor } from "./common/cursor-pagination";

const AUTHOR_SELECT = { select: { id: true, name: true } } as const;

function isUniqueConstraintError(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
}

@UseGuards(JwtAuthGuard)
@Controller("community/posts")
export class PostsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async list(@CurrentUser() user: AuthUser, @Query("cursor") cursor?: string, @Query("limit") limit?: string) {
    const take = clampLimit(limit);
    const { items, nextCursor } = await paginateByCursor(
      (args) =>
        this.prisma.communityPost.findMany({
          where: { deletedAt: null },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          select: {
            id: true,
            body: true,
            createdAt: true,
            author: AUTHOR_SELECT,
            _count: { select: { comments: true, likes: true } },
            likes: { where: { userId: user.userId }, select: { id: true } },
          },
          ...args,
        }),
      cursor,
      take,
    );
    return {
      items: items.map(({ likes, ...post }) => ({ ...post, likedByMe: likes.length > 0 })),
      nextCursor,
    };
  }

  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 5 * 60_000 } })
  @Post()
  async create(@Body() dto: CreatePostDto, @CurrentUser() user: AuthUser) {
    return this.prisma.communityPost.create({
      data: { authorId: user.userId, body: dto.body },
      select: { id: true, body: true, createdAt: true, author: AUTHOR_SELECT },
    });
  }

  @Delete(":id")
  async delete(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    const post = await this.prisma.communityPost.findFirst({ where: { id, deletedAt: null }, select: { authorId: true } });
    if (!post) throw new NotFoundException();
    const mode = resolveDeleteMode(post.authorId, user);
    if (mode === "own") {
      await this.prisma.communityPost.update({ where: { id }, data: { deletedAt: new Date() } });
    } else {
      await this.prisma.communityPost.delete({ where: { id } });
    }
    return { message: "Post deleted" };
  }

  @Get(":id/comments")
  async listComments(@Param("id") postId: string, @Query("cursor") cursor?: string, @Query("limit") limit?: string) {
    const take = clampLimit(limit);
    return paginateByCursor(
      (args) =>
        this.prisma.communityComment.findMany({
          where: { postId, deletedAt: null },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          select: { id: true, body: true, createdAt: true, author: AUTHOR_SELECT, _count: { select: { likes: true } } },
          ...args,
        }),
      cursor,
      take,
    );
  }

  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 5 * 60_000 } })
  @Post(":id/comments")
  async createComment(@Param("id") postId: string, @Body() dto: CreateCommentDto, @CurrentUser() user: AuthUser) {
    const post = await this.prisma.communityPost.findFirst({ where: { id: postId, deletedAt: null }, select: { id: true } });
    if (!post) throw new NotFoundException();
    return this.prisma.communityComment.create({
      data: { postId, authorId: user.userId, body: dto.body },
      select: { id: true, body: true, createdAt: true, author: AUTHOR_SELECT },
    });
  }

  @Post(":id/like")
  async like(@Param("id") postId: string, @CurrentUser() user: AuthUser) {
    const post = await this.prisma.communityPost.findFirst({ where: { id: postId, deletedAt: null }, select: { id: true } });
    if (!post) throw new NotFoundException();
    try {
      await this.prisma.communityPostLike.create({ data: { postId, userId: user.userId } });
    } catch (err) {
      if (!isUniqueConstraintError(err)) throw err;
    }
    return { liked: true };
  }

  @Delete(":id/like")
  async unlike(@Param("id") postId: string, @CurrentUser() user: AuthUser) {
    await this.prisma.communityPostLike.deleteMany({ where: { postId, userId: user.userId } });
    return { liked: false };
  }
}

@UseGuards(JwtAuthGuard)
@Controller("community/comments")
export class CommentsController {
  constructor(private readonly prisma: PrismaService) {}

  @Delete(":id")
  async delete(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    const comment = await this.prisma.communityComment.findFirst({
      where: { id, deletedAt: null },
      select: { authorId: true },
    });
    if (!comment) throw new NotFoundException();
    const mode = resolveDeleteMode(comment.authorId, user);
    if (mode === "own") {
      await this.prisma.communityComment.update({ where: { id }, data: { deletedAt: new Date() } });
    } else {
      await this.prisma.communityComment.delete({ where: { id } });
    }
    return { message: "Comment deleted" };
  }

  @Post(":id/like")
  async like(@Param("id") commentId: string, @CurrentUser() user: AuthUser) {
    const comment = await this.prisma.communityComment.findFirst({
      where: { id: commentId, deletedAt: null },
      select: { id: true },
    });
    if (!comment) throw new NotFoundException();
    try {
      await this.prisma.communityCommentLike.create({ data: { commentId, userId: user.userId } });
    } catch (err) {
      if (!isUniqueConstraintError(err)) throw err;
    }
    return { liked: true };
  }

  @Delete(":id/like")
  async unlike(@Param("id") commentId: string, @CurrentUser() user: AuthUser) {
    await this.prisma.communityCommentLike.deleteMany({ where: { commentId, userId: user.userId } });
    return { liked: false };
  }
}
