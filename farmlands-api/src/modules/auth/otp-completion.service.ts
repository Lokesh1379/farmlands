import mongoose from "mongoose";

import User from "../users/user.model.js";
import { UserRole, UserStatus } from "../users/user.types.js";

import UserProfile from "../user-profiles/user-profile.model.js";

import AuthIdentity from "./auth-identity.model.js";
import { AuthProvider } from "./auth.types.js";

import { createSession } from "./session.service.js";

import {
  validateRegistrationToken,
  consumeRegistrationToken,
  RegistrationTokenError,
} from "./registration-token.service.js";

import type { CompleteRegistrationInput } from "./complete-registration.schema.js";

import { createAuditLog } from "../audit/audit.service.js";
import { AuditAction, AuditStatus } from "../audit/audit.types.js";

export class OTPRegistrationConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OTPRegistrationConflictError";
  }
}

interface CompleteOTPRegistrationOptions {
  deviceName?: string;
  userAgent?: string;
  ipAddress?: string;
}

async function recordPhoneRegistrationAudit(options: {
  status: AuditStatus;
  reason: string;
  userId?: string;
  role?: UserRole;
  ipAddress?: string;
  userAgent?: string;
}) {
  try {
    await createAuditLog({
      actor: {
        userId: options.userId
          ? new mongoose.Types.ObjectId(options.userId)
          : null,
        role: options.role ?? null,
      },
      action: AuditAction.USER_REGISTERED,
      target: {
        resourceType: "USER",
        resourceId: options.userId
          ? new mongoose.Types.ObjectId(options.userId)
          : null,
      },
      status: options.status,
      metadata: {
        provider: AuthProvider.PHONE_OTP,
        reason: options.reason,
      },
      ipAddress: options.ipAddress ?? null,
      userAgent: options.userAgent ?? null,
    });
  } catch (error) {
    console.error("Phone registration audit logging failed:", error);
  }
}

export async function completeOTPRegistration(
  input: CompleteRegistrationInput,
  options: CompleteOTPRegistrationOptions = {},
) {
  const tokenData = await validateRegistrationToken(input.registrationToken);

  const mongoSession = await mongoose.startSession();

  let registeredUser:
    | {
        id: string;
        firstName: string;
        lastName: string;
        phone: string;
        role: UserRole;
        status: UserStatus;
        isPhoneVerified: boolean;
        lastLoginAt: Date;
      }
    | undefined;

  let transactionCommitted = false;

  try {
    await mongoSession.withTransaction(async () => {
      const verifiedPhone = await consumeRegistrationToken(
        tokenData.tokenId,
        mongoSession,
      );

      const existingPhone = await User.findOne({
        phone: verifiedPhone,
      }).session(mongoSession);

      if (existingPhone) {
        throw new OTPRegistrationConflictError(
          "An account with this phone number already exists",
        );
      }

      const now = new Date();

      // 1. Create user.
      const [user] = await User.create(
        [
          {
            firstName: input.firstName,
            lastName: input.lastName,
            phone: verifiedPhone,
            role: input.role as UserRole,
            status: UserStatus.ACTIVE,
            isEmailVerified: false,
            isPhoneVerified: true,
            lastLoginAt: now,
          },
        ],
        {
          session: mongoSession,
        },
      );

      // 2. Create user profile.
      const fullName = `${user.firstName} ${user.lastName}`.trim();

      await UserProfile.create(
        [
          {
            userId: user._id,
            firstName: user.firstName,
            lastName: user.lastName,
            displayName: fullName,
            avatarUrl: null,
            dateOfBirth: null,
            gender: null,
            preferredLanguage: input.preferredLanguage ?? "en",
            address: {
              country: "India",
            },
            location: null,
          },
        ],
        {
          session: mongoSession,
        },
      );

      // 3. Create PHONE_OTP authentication identity.
      await AuthIdentity.create(
        [
          {
            userId: user._id,
            provider: AuthProvider.PHONE_OTP,
            providerSubject: verifiedPhone,
            verifiedAt: now,
          },
        ],
        {
          session: mongoSession,
        },
      );

      registeredUser = {
        id: user._id.toString(),
        firstName: user.firstName,
        lastName: user.lastName,
        phone: verifiedPhone,
        role: user.role,
        status: user.status,
        isPhoneVerified: user.isPhoneVerified,
        lastLoginAt: user.lastLoginAt!,
      };
    });

    transactionCommitted = true;

    if (!registeredUser) {
      throw new Error("Registration could not be completed");
    }

    await recordPhoneRegistrationAudit({
      status: AuditStatus.SUCCESS,
      reason: "ACCOUNT_CREATED",
      userId: registeredUser.id,
      role: registeredUser.role,
      ipAddress: options.ipAddress,
      userAgent: options.userAgent,
    });

    const session = await createSession({
      userId: new mongoose.Types.ObjectId(registeredUser.id),
      deviceName: options.deviceName ?? "Web Browser",
      userAgent: options.userAgent,
      ipAddress: options.ipAddress,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });

    return {
      user: registeredUser,
      session: {
        id: session.sessionId,
        token: session.token,
        expiresAt: session.expiresAt,
      },
    };
  } catch (error) {
    let registrationError = error;

    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === 11000
    ) {
      registrationError = new OTPRegistrationConflictError(
        "An account with this phone number already exists",
      );
    }

    if (!transactionCommitted) {
      await recordPhoneRegistrationAudit({
        status: AuditStatus.FAILURE,
        reason:
          registrationError instanceof OTPRegistrationConflictError
            ? "ACCOUNT_ALREADY_EXISTS"
            : registrationError instanceof RegistrationTokenError
              ? "REGISTRATION_TOKEN_INVALID"
              : "REGISTRATION_FAILED",
        ipAddress: options.ipAddress,
        userAgent: options.userAgent,
      });
    }

    if (
      registrationError instanceof OTPRegistrationConflictError ||
      registrationError instanceof RegistrationTokenError
    ) {
      throw registrationError;
    }

    throw registrationError;
  } finally {
    await mongoSession.endSession();
  }
}
