import { createHash, randomBytes } from "node:crypto";
import mongoose, { Types } from "mongoose";

import { AuthProvider } from "../auth.types.js";
import AuthIdentity from "../auth-identity.model.js";
import Session from "../session.model.js";
import { hashPassword } from "../password.service.js";
import User from "../../users/user.model.js";
import { UserStatus } from "../../users/user.types.js";
import {
  VerificationPurpose,
  VerificationMethod,
} from "../verification.types.js";
import VerificationToken from "../verification-token.model.js";
import { sendEmail } from "../email.service.js";
import { env } from "../../../config/env.js";
import OTPChallenge from "../otp-challenge.model.js";
import {
  createOTPChallenge,
  verifyOTPChallenge,
  OTPServiceError,
} from "../otp-challenge.service.js";
import { OTPPurpose } from "../otp-challenge.types.js";

// Escape HTML to prevent HTML injection in email content.
function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };

    return entities[character];
  });
}

// Check whether a MongoDB error is a duplicate-key error.
function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  );
}

// Generate and store a password reset token transactionally.
// Only the token hash is stored in MongoDB.
async function createPasswordResetToken(
  userId: Types.ObjectId,
  method: VerificationMethod,
): Promise<{
  resetToken: string;
  expiresAt: Date;
}> {
  const resetToken = randomBytes(32).toString("base64url");

  const tokenHash = createHash("sha256").update(resetToken).digest("hex");

  const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

  const maxAttempts = 3;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const mongoSession = await mongoose.startSession();

    try {
      await mongoSession.withTransaction(async () => {
        const now = new Date();

        // Invalidate previous unused password reset tokens.
        await VerificationToken.updateMany(
          {
            userId,
            purpose: VerificationPurpose.PASSWORD_RESET,
            consumedAt: null,
          },
          {
            $set: {
              consumedAt: now,
            },
          },
          {
            session: mongoSession,
          },
        );

        // Create the new reset token.
        await VerificationToken.create(
          [
            {
              userId,
              tokenHash,
              purpose: VerificationPurpose.PASSWORD_RESET,
              method,
              expiresAt,
              consumedAt: null,
            },
          ],
          {
            session: mongoSession,
          },
        );
      });

      return {
        resetToken,
        expiresAt,
      };
    } catch (error) {
      if (!isDuplicateKeyError(error) || attempt === maxAttempts) {
        throw error;
      }
    } finally {
      await mongoSession.endSession();
    }
  }

  throw new Error("Unable to create password reset token");
}

// Request an email password reset.
export async function requestPasswordReset(email: string): Promise<void> {
  const normalizedEmail = email.trim().toLowerCase();

  const user = await User.findOne({
    email: normalizedEmail,
    status: UserStatus.ACTIVE,
    isEmailVerified: true,
  }).exec();

  // Do not reveal whether an email address is registered.
  if (!user || !user.email) return;

  const userId = user._id as Types.ObjectId;
  const firstName = user.firstName;
  const safeFirstName = escapeHtml(firstName);
  const userEmail = user.email;

  // Create a new reset token.
  const { resetToken } = await createPasswordResetToken(
    userId,
    VerificationMethod.EMAIL,
  );

  const resetUrl = `${env.FRONTEND_URL}/reset-password?token=${encodeURIComponent(resetToken)}`;

  await sendEmail({
    to: userEmail,
    subject: "Reset your FarmLand password",
    html: `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;padding:24px;">
        <h2>Reset your FarmLand password</h2>
        <p>Hello ${safeFirstName},</p>
        <p>We received a request to reset your FarmLand account password.</p>

        <p>
          <a
            href="${resetUrl}"
            style="display:inline-block;background:#15803d;color:#fff;padding:12px 24px;text-decoration:none;border-radius:6px;"
          >
            Reset Password
          </a>
        </p>

        <p>This link expires in 15 minutes and can only be used once.</p>
        <p>If you did not request this, you can safely ignore this email.</p>
      </div>
    `,
    text: `
Hello ${firstName},

We received a request to reset your FarmLand password.

Reset your password here:
${resetUrl}

This link expires in 15 minutes and can only be used once.

If you did not request this, ignore this email.
    `,
  });
}

// Reset password using a valid email or phone reset token.
export async function resetPassword(
  token: string,
  newPassword: string,
): Promise<{
  userId: string;
  method: VerificationMethod;
} | null> {
  if (!token?.trim()) return null;

  const tokenHash = createHash("sha256").update(token).digest("hex");

  const passwordHash = await hashPassword(newPassword);

  const mongoSession = await mongoose.startSession();

  try {
    let resetResult: {
      userId: string;
      method: VerificationMethod;
    } | null = null;

    await mongoSession.withTransaction(async () => {
      const now = new Date();

      // Atomically consume a valid, unused reset token.
      const verificationToken = await VerificationToken.findOneAndUpdate(
        {
          tokenHash,
          purpose: VerificationPurpose.PASSWORD_RESET,
          consumedAt: null,
          expiresAt: { $gt: now },
        },
        {
          $set: {
            consumedAt: now,
          },
        },
        {
          returnDocument: "after",
          session: mongoSession,
        },
      );

      if (!verificationToken) return;

      // Revalidate that the account is still active.
      const user = await User.findOne({
        _id: verificationToken.userId,
        status: UserStatus.ACTIVE,
      })
        .session(mongoSession)
        .select("_id");

      if (!user) {
        throw new Error("Password reset is unavailable for this account");
      }

      // Update the password identity.
      const identityUpdate = await AuthIdentity.updateOne(
        {
          userId: verificationToken.userId,
          provider: AuthProvider.EMAIL_PASSWORD,
        },
        {
          $set: {
            passwordHash,
          },
        },
        {
          session: mongoSession,
        },
      );

      if (identityUpdate.matchedCount !== 1) {
        throw new Error("Email/password identity not found");
      }

      // Revoke all existing sessions.
      await Session.updateMany(
        {
          userId: verificationToken.userId,
          revokedAt: null,
        },
        {
          $set: {
            revokedAt: now,
          },
        },
        {
          session: mongoSession,
        },
      );

      // Consume all other unused password reset tokens.
      await VerificationToken.updateMany(
        {
          userId: verificationToken.userId,
          purpose: VerificationPurpose.PASSWORD_RESET,
          consumedAt: null,
        },
        {
          $set: {
            consumedAt: now,
          },
        },
        {
          session: mongoSession,
        },
      );

      resetResult = {
        userId: verificationToken.userId.toString(),
        method: verificationToken.method ?? VerificationMethod.EMAIL,
      };
    });

    return resetResult;
  } finally {
    await mongoSession.endSession();
  }
}

// Request a phone password reset.
export async function requestPhonePasswordReset(phone: string): Promise<{
  challengeId: string;
  expiresAt: Date;
}> {
  const normalizedPhone = phone.trim();

  const user = await User.findOne({
    phone: normalizedPhone,
    status: UserStatus.ACTIVE,
    isPhoneVerified: true,
  }).exec();

  if (!user) {
    return {
      challengeId: new Types.ObjectId().toString(),
      expiresAt: new Date(Date.now() + 5 * 60 * 1000),
    };
  }

  const passwordIdentity = await AuthIdentity.findOne({
    userId: user._id,
    provider: AuthProvider.EMAIL_PASSWORD,
  }).exec();

  if (!passwordIdentity) {
    return {
      challengeId: new Types.ObjectId().toString(),
      expiresAt: new Date(Date.now() + 5 * 60 * 1000),
    };
  }

  const challenge = await createOTPChallenge({
    destination: normalizedPhone,
    purpose: OTPPurpose.PASSWORD_RESET,
    userId: user._id as Types.ObjectId,
  });

  return {
    challengeId: challenge.challengeId,
    expiresAt: challenge.expiresAt,
  };
}

// Verify phone OTP and generate a password reset token.
export async function verifyPhonePasswordResetOTP(
  challengeId: string,
  otp: string,
): Promise<{
  resetToken: string;
  expiresAt: Date;
}> {
  // Retrieve the account associated with the OTP challenge.
  const challenge = await OTPChallenge.findById(challengeId).select(
    "userId purpose destination",
  );

  if (
    !challenge ||
    challenge.purpose !== OTPPurpose.PASSWORD_RESET ||
    !challenge.userId
  ) {
    throw new OTPServiceError(
      "OTP_INVALID",
      "Invalid or unavailable OTP challenge",
    );
  }

  const userId = challenge.userId;

  // Verify OTP, purpose and account ownership.
  const verification = await verifyOTPChallenge(
    challengeId,
    otp,
    OTPPurpose.PASSWORD_RESET,
    userId,
  );

  // Revalidate account eligibility.
  const user = await User.findOne({
    _id: userId,
    phone: verification.destination,
    status: UserStatus.ACTIVE,
    isPhoneVerified: true,
  });

  if (!user) {
    throw new OTPServiceError(
      "PASSWORD_RESET_NOT_AVAILABLE",
      "Password reset is unavailable for this account",
    );
  }

  // Ensure this account has a password identity.
  const passwordIdentity = await AuthIdentity.findOne({
    userId,
    provider: AuthProvider.EMAIL_PASSWORD,
  });

  if (!passwordIdentity) {
    throw new OTPServiceError(
      "PASSWORD_RESET_NOT_AVAILABLE",
      "Password reset is unavailable for this account",
    );
  }

  // Create a new reset token transactionally.
  const { resetToken, expiresAt } = await createPasswordResetToken(
    userId,
    VerificationMethod.PHONE,
  );

  return {
    resetToken,
    expiresAt,
  };
}
