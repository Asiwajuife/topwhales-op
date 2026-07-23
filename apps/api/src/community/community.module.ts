import { Module } from "@nestjs/common";
import { ThrottlerModule } from "@nestjs/throttler";
import { PostsController, CommentsController } from "./posts.controller";

@Module({
  imports: [ThrottlerModule.forRoot([{ name: "default", ttl: 60_000, limit: 20 }])],
  controllers: [PostsController, CommentsController],
})
export class CommunityModule {}
