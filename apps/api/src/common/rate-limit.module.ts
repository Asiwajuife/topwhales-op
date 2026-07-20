import { Global, Module } from "@nestjs/common";
import { ThrottlerModule } from "@nestjs/throttler";

/**
 * @nestjs/throttler's ThrottlerModule isn't global, so ThrottlerGuard is only
 * resolvable from modules that import it directly. Wrapping it here and
 * importing this once in AppModule makes ThrottlerGuard available everywhere
 * via DI, without registering it as an APP_GUARD (which would throttle every
 * route) — each endpoint opts in individually with @UseGuards(ThrottlerGuard).
 */
@Global()
@Module({
  imports: [ThrottlerModule.forRoot([{ name: "default", ttl: 60_000, limit: 20 }])],
  exports: [ThrottlerModule],
})
export class RateLimitModule {}
