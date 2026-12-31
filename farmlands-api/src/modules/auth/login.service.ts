import AuthIdentity from "./auth-identity.model.js";
import { AuthProvider } from "./auth.types.js";

import User from "../users/user.model.js";
import { UserStatus } from "../users/user.types.js";
import { createSession } from "./session.service.js";
import {
  performDummyPasswordVerification,
  verifyPassword,
} from "./password.service.js";
import type { LoginInput } from "./schemas/login.schema.js";

import { createAuditLog } from "../audit/audit.service.js";
import { AuditAction, AuditStatus } from "../audit/audit.types.js";

interface LoginAuditContext {
  ipAddress?: string;
  userAgent?: string;
}

async function recordLoginAudit(
  status: AuditStatus,
  reason: string,
  context?: LoginAuditContext,
  user?: {
    id: import("mongoose").Types.ObjectId;
    role: string;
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
        provider: AuthProvider.EMAIL_PASSWORD,
        reason,
      },
      ipAddress: context?.ipAddress ?? null,
      userAgent: context?.userAgent ?? null,
    });
  } catch (error) {
    // Audit failures must never change authentication behavior.
    console.error("Failed to record login audit event:", error);
  }
}

export class InvalidCredentialsError extends Error {
  constructor() {
    super("Invalid email or password");
    this.name = "InvalidCredentialsError";
  }
}

export class AccountNotActiveError extends Error {
  constructor() {
    super(
      "Your account is not active. Please verify your email or contact support.",
    );
    this.name = "AccountNotActiveError";
  }
}

export async function loginWithEmailPassword(
  input: LoginInput,
  context?: LoginAuditContext,
) {
  const email = input.email.toLowerCase().trim();

  const identity = await AuthIdentity.findOne({
    provider: AuthProvider.EMAIL_PASSWORD,
    providerSubject: email,
  }).select("+passwordHash");

  if (!identity || !identity.passwordHash) {
    await performDummyPasswordVerification(input.password);

    await recordLoginAudit(AuditStatus.FAILURE, "INVALID_CREDENTIALS", context);

    throw new InvalidCredentialsError();
  }

  const passwordMatches = await verifyPassword(
    input.password,
    identity.passwordHash,
  );

  if (!passwordMatches) {
    await recordLoginAudit(AuditStatus.FAILURE, "INVALID_CREDENTIALS", context);

    throw new InvalidCredentialsError();
  }

  const user = await User.findById(identity.userId);

  if (!user) {
    await recordLoginAudit(AuditStatus.FAILURE, "INVALID_CREDENTIALS", context);

    throw new InvalidCredentialsError();
  }

  if (
    user.status !== UserStatus.ACTIVE ||
    !user.isEmailVerified ||
    !identity.verifiedAt
  ) {
    await recordLoginAudit(AuditStatus.FAILURE, "ACCOUNT_NOT_ACTIVE", context, {
      id: user._id,
      role: user.role,
    });

    throw new AccountNotActiveError();
  }

  const session = await createSession({
    userId: user._id,
    deviceName: "Web Browser",
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
  });

  user.lastLoginAt = new Date();
  await user.save();

  await recordLoginAudit(AuditStatus.SUCCESS, "LOGIN_SUCCESS", context, {
    id: user._id,
    role: user.role,
  });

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
