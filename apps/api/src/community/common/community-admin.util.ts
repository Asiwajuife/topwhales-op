import { ForbiddenException } from "@nestjs/common";
import { AuthUser } from "@/auth/decorators/current-user.decorator";

// Read lazily (not cached at module load) so ADMIN_EMAILS can vary across tests/deploys without a process restart.
function adminEmails(): Set<string> {
  return new Set(
    (process.env.ADMIN_EMAILS ?? "")
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean),
  );
}

export function isAdminEmail(email: string): boolean {
  return adminEmails().has(email.toLowerCase());
}

/**
 * Self-service deletes stay soft (undoable); admin-initiated takedowns (the only
 * moderation path this feature has) hard-delete, since the real use case is
 * abuse/legal removal where "still in the DB, just filtered" isn't sufficient.
 */
export function resolveDeleteMode(authorId: string, user: AuthUser): "own" | "admin" {
  if (authorId === user.userId) return "own";
  if (isAdminEmail(user.email)) return "admin";
  throw new ForbiddenException("You can only delete your own content");
}
