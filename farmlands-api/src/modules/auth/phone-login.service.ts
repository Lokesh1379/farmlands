import { Types } from "mongoose";

import User from "../users/user.model.js";
import { UserRole, UserStatus } from "../users/user.types.js";

import AuthIdentity from "./auth-identity.model.js";
import { AuthProvider } from "./auth.types.js";

import { createSession } from "./session.service.js";

import {
  verifyOTPChallenge,
  OTPServiceError,
} from "./otp-challenge.service.js";

import { OTPPurpose } from "./otp-challenge.types.js";

import { createAuditLog } from "../audit/audit.service.js";
import { AuditAction, AuditStatus } from "../audit/audit.types.js";

interface PhoneLoginInput {
  challengeId: string;
  otp: string;
}

interface PhoneLoginOptions {
  deviceName?: string;
  userAgent?: string;
  ipAddress?: string;
}

async function recordPhoneLoginAudit(
  status: AuditStatus,
  reason: string,
  options: PhoneLoginOptions,
  user?: {
    id: Types.ObjectId;
    role: UserRole;
  },
): Promise<void> {
  try {
    await createAuditLog({
      actor: {
        userId: user?.id ?? null,
        role: user?.role ?? null,
      },
      action: AuditAction.USER_LOGIN,
      target: {
        resourceType: "AUTHENTICATION",
        resourceId: user?.id ?? null,
      },
      status,
      metadata: {
        provider: AuthProvider.PHONE_OTP,
        reason,
      },
      ipAddress: options.ipAddress ?? null,
      userAgent: options.userAgent ?? null,
    });
  } catch (error) {
    // Audit failures must never change authentication behavior.
    console.error("Failed to record phone login audit event:", error);
  }
}

export class InvalidPhoneOTPCredentialsError extends Error {
  constructor() {
    super("Invalid phone number or OTP");
    this.name = "InvalidPhoneOTPCredentialsError";
  }
}

export class PhoneOTPAccountNotActiveError extends Error {
  constructor() {
    super("Your account is not active. Please contact support.");
    this.name = "PhoneOTPAccountNotActiveError";
  }
}

export async function loginWithPhoneOTP(
  input: PhoneLoginInput,
  options: PhoneLoginOptions = {},
) {
  // 1. Verify and consume the LOGIN OTP.
  let verification;

  try {
    verification = await verifyOTPChallenge(
      input.challengeId,
      input.otp,
      OTPPurpose.LOGIN,
    );
  } catch (error) {
    if (error instanceof OTPServiceError) {
      await recordPhoneLoginAudit(
        AuditStatus.FAILURE,
        "OTP_VERIFICATION_FAILED",
        options,
      );
    }

    throw error;
  }

  const phone = verification.destination;

  // 2. Find the existing account with a verified phone.
  const user = await User.findOne({
    phone,
    isPhoneVerified: true,
  });

  if (!user) {
    await recordPhoneLoginAudit(
      AuditStatus.FAILURE,
      "INVALID_CREDENTIALS",
      options,
    );

    throw new InvalidPhoneOTPCredentialsError();
  }

  // 3. Ensure the account is active.
  if (user.status !== UserStatus.ACTIVE) {
    await recordPhoneLoginAudit(
      AuditStatus.FAILURE,
      "ACCOUNT_NOT_ACTIVE",
      options,
      {
        id: user._id,
        role: user.role,
      },
    );

    throw new PhoneOTPAccountNotActiveError();
  }

  // 4. Confirm that the phone identity belongs to this account.
  const identity = await AuthIdentity.findOne({
    userId: user._id,
    provider: AuthProvider.PHONE_OTP,
    providerSubject: phone,
  });

  if (!identity) {
    await recordPhoneLoginAudit(
      AuditStatus.FAILURE,
      "INVALID_CREDENTIALS",
      options,
      {
        id: user._id,
        role: user.role,
      },
    );

    throw new InvalidPhoneOTPCredentialsError();
  }

  const session = await createSession({
    userId: user._id,
    deviceName: options.deviceName ?? "Web Browser",
    userAgent: options.userAgent,
    ipAddress: options.ipAddress,
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
  });

  user.lastLoginAt = new Date();
  await user.save();
  // 7. Record successful login.
  await recordPhoneLoginAudit(AuditStatus.SUCCESS, "LOGIN_SUCCESS", options, {
    id: user._id,
    role: user.role,
  });

  // 8. Return safe user information and session.
  return {
    user: {
      id: user._id.toString(),
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      phone: user.phone,
      role: user.role,
      status: user.status,
      avatarUrl: user.avatarUrl,
      lastLoginAt: user.lastLoginAt,
    },
    session: {
      id: session.sessionId,
      token: session.token,
      expiresAt: session.expiresAt,
    },
  };
}
