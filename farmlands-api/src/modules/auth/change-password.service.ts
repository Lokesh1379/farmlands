import mongoose from "mongoose";
import AuthIdentity from "./auth-identity.model.js";
import { AuthProvider } from "./auth.types.js";
import Session from "./session.model.js";
import { hashPassword, verifyPassword } from "./password.service.js";
import { ChangePasswordInput } from "./schemas/reset-password.schema.js";

export class ChangePasswordError extends Error {
  constructor(
    public readonly code:
      | "PASSWORD_IDENTITY_NOT_FOUND"
      | "CURRENT_PASSWORD_INVALID",
    message: string,
  ) {
    super(message);
    this.name = "ChangePasswordError";
  }
}

export async function changeUserPassword(
  userId: string,
  input: ChangePasswordInput,
): Promise<{ revokedSessions: number }> {
  const mongoSession = await mongoose.startSession();

  try {
    let revokedSessions = 0;

    await mongoSession.withTransaction(async () => {
      const identity = await AuthIdentity.findOne({
        userId,
        provider: AuthProvider.EMAIL_PASSWORD,
      })
        .select("+passwordHash")
        .session(mongoSession);

      if (!identity?.passwordHash) {
        throw new ChangePasswordError(
          "PASSWORD_IDENTITY_NOT_FOUND",
          "Password authentication is not available for this account",
        );
      }

      const isCurrentPasswordValid = await verifyPassword(
        input.currentPassword,
        identity.passwordHash,
      );

      if (!isCurrentPasswordValid) {
        throw new ChangePasswordError(
          "CURRENT_PASSWORD_INVALID",
          "Current password is incorrect",
        );
      }

      const newPasswordHash = await hashPassword(input.newPassword);

      const passwordUpdate = await AuthIdentity.updateOne(
        {
          _id: identity._id,
          userId,
          provider: AuthProvider.EMAIL_PASSWORD,
          passwordHash: identity.passwordHash,
        },
        {
          $set: {
            passwordHash: newPasswordHash,
          },
        },
        {
          session: mongoSession,
        },
      );

      if (passwordUpdate.modifiedCount !== 1) {
        throw new Error("Password changed concurrently. Please try again.");
      }

      if (passwordUpdate.modifiedCount !== 1) {
        throw new Error("Unable to update password");
      }

      const sessionResult = await Session.updateMany(
        {
          userId,
          revokedAt: null,
        },
        {
          $set: {
            revokedAt: new Date(),
          },
        },
        {
          session: mongoSession,
        },
      );

      revokedSessions = sessionResult.modifiedCount;
    });

    return { revokedSessions };
  } finally {
    await mongoSession.endSession();
  }
}
