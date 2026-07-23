import { UserThrottlerGuard } from "./user-throttler.guard";

describe("UserThrottlerGuard", () => {
  it("keys the throttle tracker on the authenticated user's id", async () => {
    const guard = Object.create(UserThrottlerGuard.prototype) as UserThrottlerGuard;
    const tracker = await (guard as unknown as { getTracker: (req: Record<string, unknown>) => Promise<string> }).getTracker({
      user: { userId: "user-1" },
      ip: "203.0.113.5",
    });

    expect(tracker).toBe("user-1");
  });

  it("falls back to IP if somehow called without an authenticated user", async () => {
    const guard = Object.create(UserThrottlerGuard.prototype) as UserThrottlerGuard;
    const tracker = await (guard as unknown as { getTracker: (req: Record<string, unknown>) => Promise<string> }).getTracker({
      ip: "203.0.113.5",
    });

    expect(tracker).toBe("203.0.113.5");
  });
});
