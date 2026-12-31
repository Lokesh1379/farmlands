import { createHash, randomBytes } from "node:crypto";

const ADMIN_INVITATION_EXPIRY_HOURS = 24;

export interface GeneratedAdminInvitationToken {
  token: string;
  tokenHash: string;
  expiresAt: Date;
}

/**
 * Generate a secure administrator invitation token.
 *
 * The raw token is returned only once and must never be stored.
 */
export function generateAdminInvitationToken(): GeneratedAdminInvitationToken {
  const token = randomBytes(32).toString("base64url");

  const tokenHash = hashAdminInvitationToken(token);

  const expiresAt = new Date(
    Date.now() + ADMIN_INVITATION_EXPIRY_HOURS * 60 * 60 * 1000,
  );

  return {
    token,
    tokenHash,
    expiresAt,
  };
}

/**
 * Hash an invitation token using SHA-256.
 *
 * Only the hash should be stored in MongoDB.
 */
export function hashAdminInvitationToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
