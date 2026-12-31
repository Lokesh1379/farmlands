import { createHash, randomBytes } from "node:crypto";
import { Types, type ClientSession } from "mongoose";
import Session from "./session.model.js";
import User from "../users/user.model.js";
import { UserStatus } from "../users/user.types.js";

interface CreateSessionInput {
  userId: Types.ObjectId;
  deviceName?: string;
  userAgent?: string;
  ipAddress?: string;
  expiresAt: Date;
}

export interface CreateSessionResult {
  sessionId: string;
  token: string;
  expiresAt: Date;
}

// Generate a cryptographically secure session token.
function generateSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

// Store only the SHA-256 hash of the token.
function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

// Create a new session.
export async function createSession(
  input: CreateSessionInput,
): Promise<CreateSessionResult> {
  const token = generateSessionToken();
  const tokenHash = hashSessionToken(token);

  const session = await Session.create({
    userId: input.userId,
    tokenHash,
    deviceName: input.deviceName,
    userAgent: input.userAgent,
    ipAddress: input.ipAddress,
    expiresAt: input.expiresAt,
    lastSeenAt: new Date(),
  });

  return {
    sessionId: session._id.toString(),
    token,
    expiresAt: session.expiresAt,
  };
}

// Validate a session token.

// Update lastSeenAt only when the previous update is older than 5 minutes.
const LAST_SEEN_UPDATE_INTERVAL_MS = 5 * 60 * 1000;

export async function validateSession(token: string) {
  if (!token) return null;

  const tokenHash = hashSessionToken(token);
  const now = new Date();

  // 1. Find a valid, non-revoked, non-expired session.
  const session = await Session.findOne({
    tokenHash,
    revokedAt: null,
    expiresAt: { $gt: now },
  }).select("_id userId deviceName expiresAt lastSeenAt createdAt");

  if (!session) return null;

  // 2. Verify that the associated user is active.
  const user = await User.findOne({
    _id: session.userId,
    status: UserStatus.ACTIVE,
  }).select(
    "_id firstName lastName email phone role adminRole status avatarUrl",
  );

  if (!user) return null;

  // 3. Update lastSeenAt only after the configured interval.
  const shouldUpdateLastSeen =
    now.getTime() - session.lastSeenAt.getTime() >=
    LAST_SEEN_UPDATE_INTERVAL_MS;

  if (shouldUpdateLastSeen) {
    const result = await Session.updateOne(
      {
        _id: session._id,
        revokedAt: null,
        expiresAt: { $gt: now },
        lastSeenAt: session.lastSeenAt,
      },
      {
        $set: { lastSeenAt: now },
      },
    );

    if (result.modifiedCount === 1) {
      session.lastSeenAt = now;
    }
  }

  // 4. Return authenticated session and user.
  return {
    session,
    user,
  };
}

// Revoke the current session.
export async function revokeSession(token: string): Promise<boolean> {
  if (!token) return false;

  const tokenHash = hashSessionToken(token);

  const result = await Session.updateOne(
    { tokenHash, revokedAt: null },
    { $set: { revokedAt: new Date() } },
  );

  return result.modifiedCount > 0;
}

// Revoke all active sessions for a user.
export async function revokeAllUserSessions(
  userId: Types.ObjectId,
  mongoSession?: ClientSession,
): Promise<number> {
  const query = Session.updateMany(
    { userId, revokedAt: null },
    { $set: { revokedAt: new Date() } },
  );

  if (mongoSession) {
    query.session(mongoSession);
  }

  const result = await query;

  return result.modifiedCount;
}

export async function getUserSessions(
  userId: Types.ObjectId,
  currentSessionId: string,
) {
  const sessions = await Session.find({
    userId,
    revokedAt: null,
    expiresAt: { $gt: new Date() },
  })
    .select("_id deviceName userAgent ipAddress expiresAt lastSeenAt createdAt")
    .sort({ lastSeenAt: -1 })
    .exec();

  return sessions.map((session) => ({
    id: session._id.toString(),
    deviceName: session.deviceName ?? "Unknown device",
    userAgent: session.userAgent ?? null,
    ipAddress: session.ipAddress ?? null,
    expiresAt: session.expiresAt,
    lastSeenAt: session.lastSeenAt,
    createdAt: session.createdAt,
    isCurrent: session._id.toString() === currentSessionId,
  }));
}

export async function revokeUserSession(
  userId: Types.ObjectId,
  sessionId: string,
): Promise<boolean> {
  if (!Types.ObjectId.isValid(sessionId)) {
    return false;
  }

  const result = await Session.updateOne(
    {
      _id: new Types.ObjectId(sessionId),
      userId,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    },
    {
      $set: {
        revokedAt: new Date(),
      },
    },
  );

  return result.modifiedCount === 1;
}
