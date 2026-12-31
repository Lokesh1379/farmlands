import mongoose from "mongoose";
import type { Types } from "mongoose";
import { createHash, randomBytes } from "node:crypto";

import User from "../users/user.model.js";
import { UserStatus } from "../users/user.types.js";

import AuthIdentity from "./auth-identity.model.js";
import { AuthProvider } from "./auth.types.js";

import VerificationToken from "./verification-token.model.js";
import {
  VerificationMethod,
  VerificationPurpose,
} from "./verification.types.js";

import { createAuditLog } from "../audit/audit.service.js";
import { AuditAction, AuditStatus } from "../audit/audit.types.js";

const EMAIL_VERIFICATION_TTL_MS = 15 * 60 * 1000;

interface VerifyEmailContext {
  ipAddress?: string;
  userAgent?: string | null;
}

// Generate a secure random token.
function generateVerificationToken(): string {
  return randomBytes(32).toString("base64url");
}

// Hash the token before storing it.
function hashVerificationToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

// Create a new verification token.

export async function createEmailVerificationToken(
  userId: Types.ObjectId,
  options: { cooldownMs?: number } = {},
) {
  const MAX_ATTEMPTS = 3;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const token = generateVerificationToken();
    const tokenHash = hashVerificationToken(token);
    const expiresAt = new Date(Date.now() + EMAIL_VERIFICATION_TTL_MS);

    const mongoSession = await mongoose.startSession();

    try {
      await mongoSession.withTransaction(async () => {
        const now = new Date();

        // Enforce cooldown only when explicitly requested.
        if (options.cooldownMs) {
          const cooldownThreshold = new Date(
            now.getTime() - options.cooldownMs,
          );

          const recentToken = await VerificationToken.exists({
            userId,
            purpose: VerificationPurpose.EMAIL_VERIFICATION,
            consumedAt: null,
            createdAt: { $gt: cooldownThreshold },
          }).session(mongoSession);

          if (recentToken) {
            throw new EmailVerificationCooldownError();
          }
        }

        // Consume previous active tokens.
        await VerificationToken.updateMany(
          {
            userId,
            purpose: VerificationPurpose.EMAIL_VERIFICATION,
            consumedAt: null,
          },
          {
            $set: { consumedAt: now },
          },
          { session: mongoSession },
        );

        // Create the new verification token.
        await VerificationToken.create(
          [
            {
              userId,
              tokenHash,
              purpose: VerificationPurpose.EMAIL_VERIFICATION,
              method: VerificationMethod.EMAIL,
              expiresAt,
              consumedAt: null,
            },
          ],
          { session: mongoSession },
        );
      });

      return { token, expiresAt };
    } catch (error) {
      const isDuplicateKey =
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === 11000;

      if (!isDuplicateKey || attempt === MAX_ATTEMPTS) {
        throw error;
      }
    } finally {
      await mongoSession.endSession();
    }
  }

  throw new Error("Unable to create email verification token");
}

export class EmailVerificationCooldownError extends Error {
  constructor() {
    super("Please wait before requesting another verification email.");
    this.name = "EmailVerificationCooldownError";
  }
}
// Verify an email address and activate the account.
export async function verifyEmailAddress(
  token: string,
  context: VerifyEmailContext = {},
): Promise<boolean> {
  if (!token) return false;
  // Validate the expected 32-byte base64url token format.
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) {
    return false;
  }
  const tokenHash = hashVerificationToken(token);
  const mongoSession = await mongoose.startSession();

  try {
    let verified = false;
    let verifiedUserId: Types.ObjectId | null = null;

    await mongoSession.withTransaction(async () => {
      const now = new Date();

      // 1. Find and consume a valid token atomically.
      const verificationToken = await VerificationToken.findOneAndUpdate(
        {
          tokenHash,
          purpose: VerificationPurpose.EMAIL_VERIFICATION,
          consumedAt: null,
          expiresAt: { $gt: now },
        },
        {
          $set: { consumedAt: now },
        },
        {
          returnDocument: "after",
          session: mongoSession,
        },
      );

      if (!verificationToken) {
        return;
      }

      // 2. Verify and activate the user.
      const userResult = await User.updateOne(
        {
          _id: verificationToken.userId,
          status: UserStatus.PENDING_VERIFICATION,
          isEmailVerified: false,
        },
        {
          $set: {
            isEmailVerified: true,
            status: UserStatus.ACTIVE,
          },
        },
        { session: mongoSession },
      );

      if (userResult.modifiedCount !== 1) {
        throw new Error("Unable to activate user account");
      }

      // 3. Mark email authentication identity as verified.
      const identityResult = await AuthIdentity.updateOne(
        {
          userId: verificationToken.userId,
          provider: AuthProvider.EMAIL_PASSWORD,
          verifiedAt: null,
        },
        {
          $set: { verifiedAt: now },
        },
        { session: mongoSession },
      );

      if (identityResult.modifiedCount !== 1) {
        throw new Error("Unable to verify authentication identity");
      }

      // Save the verified user ID for audit logging after commit.
      verifiedUserId = verificationToken.userId;
      verified = true;
    });

    // 4. Record successful email verification after transaction commit.
    // Audit failure must never interrupt account activation.
    if (verified && verifiedUserId) {
      try {
        await createAuditLog({
          actor: {
            userId: verifiedUserId,
            role: null,
          },
          action: AuditAction.VERIFICATION_SUBMITTED,
          target: {
            resourceType: "USER_EMAIL_VERIFICATION",
            resourceId: verifiedUserId,
          },
          status: AuditStatus.SUCCESS,
          metadata: {
            verificationType: "EMAIL",
            provider: "EMAIL_PASSWORD",
            reason: "EMAIL_VERIFICATION_SUCCESS",
          },
          ipAddress: context.ipAddress ?? null,
          userAgent: context.userAgent ?? null,
        });
      } catch (auditError) {
        // Best-effort audit logging.
        console.error("Email verification audit logging failed:", auditError);
      }
    }

    return verified;
  } finally {
    await mongoSession.endSession();
  }
}

// Validate and atomically consume a verification token.
export async function consumeEmailVerificationToken(
  token: string,
): Promise<Types.ObjectId | null> {
  if (!token) return null;

  const tokenHash = hashVerificationToken(token);

  const verificationToken = await VerificationToken.findOneAndUpdate(
    {
      tokenHash,
      purpose: VerificationPurpose.EMAIL_VERIFICATION,
      consumedAt: null,
      expiresAt: { $gt: new Date() },
    },
    {
      $set: { consumedAt: new Date() },
    },
    {
      returnDocument: "after",
    },
  ).select("+tokenHash");

  return verificationToken?.userId ?? null;
}
