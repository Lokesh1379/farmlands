import mongoose from "mongoose";

import User from "../users/user.model.js";
import { UserRole, UserStatus } from "../users/user.types.js";

import UserProfile from "../user-profiles/user-profile.model.js";

import AuthIdentity from "./auth-identity.model.js";
import { AuthProvider } from "./auth.types.js";

import { hashPassword } from "./password.service.js";
import type { RegisterInput } from "./schemas/register.schema.js";

import { createEmailVerificationToken } from "./verification.service.js";
import { sendEmail } from "./email.service.js";
import { emailVerificationTemplate } from "./templates/email-verification.template.js";

import { env } from "../../config/env.js";

import { createAuditLog } from "../audit/audit.service.js";
import { AuditAction, AuditStatus } from "../audit/audit.types.js";

export class RegistrationConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RegistrationConflictError";
  }
}

interface RegistrationAuditContext {
  ipAddress?: string;
  userAgent?: string;
}
const PUBLIC_ROLES = [
  UserRole.FARMER,
  UserRole.CUSTOMER,
  UserRole.FACTORY,
  UserRole.EXPERT,
  UserRole.ORGANIZATION,
] as const;
async function recordRegistrationAudit(options: {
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
        provider: AuthProvider.EMAIL_PASSWORD,
        reason: options.reason,
      },
      ipAddress: options.ipAddress ?? null,
      userAgent: options.userAgent ?? null,
    });
  } catch (error) {
    console.error("Registration audit logging failed:", error);
  }
}

export async function registerWithEmailPassword(
  input: RegisterInput,
  context: RegistrationAuditContext = {},
) {
  const isPublicRole = PUBLIC_ROLES.some((role) => role === input.role);

  if (!isPublicRole) {
    throw new RegistrationConflictError("Invalid registration role");
  }

  if (!input.email) {
    throw new Error("Email is required for password registration");
  }

  const email = input.email.toLowerCase().trim();
  const phone = input.phone?.trim();

  const passwordHash = await hashPassword(input.password);

  const mongoSession = await mongoose.startSession();

  try {
    let registeredUser:
      | {
          id: string;
          firstName: string;
          lastName: string;
          email: string;
          phone?: string;
          role: string;
          status: string;
        }
      | undefined;

    await mongoSession.withTransaction(async () => {
      const existingEmail = await User.findOne({ email }).session(mongoSession);

      if (existingEmail) {
        throw new RegistrationConflictError(
          "An account with this email already exists",
        );
      }

      if (phone) {
        const existingPhone = await User.findOne({ phone }).session(
          mongoSession,
        );

        if (existingPhone) {
          throw new RegistrationConflictError(
            "An account with this phone number already exists",
          );
        }
      }

      // 1. Create user.
      const [user] = await User.create(
        [
          {
            firstName: input.firstName,
            lastName: input.lastName,
            email,
            phone,
            role: input.role,
            status: UserStatus.PENDING_VERIFICATION,
            isEmailVerified: false,
            isPhoneVerified: false,
          },
        ],
        { session: mongoSession },
      );

      // 2. Create authentication identity.
      await AuthIdentity.create(
        [
          {
            userId: user._id,
            provider: AuthProvider.EMAIL_PASSWORD,
            providerSubject: email,
            passwordHash,
            verifiedAt: null,
          },
        ],
        { session: mongoSession },
      );

      // 3. Create user profile in the same transaction.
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
        { session: mongoSession },
      );

      registeredUser = {
        id: user._id.toString(),
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email!,
        phone: user.phone,
        role: user.role,
        status: user.status,
      };
    });

    if (!registeredUser) {
      throw new Error("Registration could not be completed");
    }

    await recordRegistrationAudit({
      status: AuditStatus.SUCCESS,
      reason: "ACCOUNT_CREATED",
      userId: registeredUser.id,
      role: input.role,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });

    let emailSent = false;

    try {
      const verification = await createEmailVerificationToken(
        new mongoose.Types.ObjectId(registeredUser.id),
      );

      const verificationUrl = new URL("/verify-email", env.FRONTEND_URL);

      verificationUrl.searchParams.set("token", verification.token);
      verificationUrl.searchParams.set("lang", input.preferredLanguage ?? "en");

      const emailContent = emailVerificationTemplate({
        firstName: registeredUser.firstName,
        verificationUrl: verificationUrl.toString(),
        expiresInMinutes: 15,
        locale: input.preferredLanguage,
      });

      await sendEmail({
        to: registeredUser.email,
        subject: emailContent.subject,
        html: emailContent.html,
        text: emailContent.text,
      });

      emailSent = true;
    } catch (error) {
      console.error("Registration verification email process failed:", error);
    }

    return {
      ...registeredUser,
      verificationEmailSent: emailSent,
    };
  } catch (error) {
    let registrationError = error;

    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === 11000
    ) {
      registrationError = new RegistrationConflictError(
        "An account with this email or phone number already exists",
      );
    }

    await recordRegistrationAudit({
      status: AuditStatus.FAILURE,
      reason:
        registrationError instanceof RegistrationConflictError
          ? "ACCOUNT_ALREADY_EXISTS"
          : "REGISTRATION_FAILED",
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });

    throw registrationError;
  } finally {
    await mongoSession.endSession();
  }
}
