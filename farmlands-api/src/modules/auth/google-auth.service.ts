import type { Locale } from "../../localization/locale.js";
import { OAuth2Client } from "google-auth-library";
import { env } from "../../config/env.js";
import mongoose, { Types } from "mongoose";
import UserProfile from "../user-profiles/user-profile.model.js";
import User from "../users/user.model.js";
import { UserRole, UserStatus } from "../users/user.types.js";
import { AdminRole } from "./permissions/permission.types.js";
import AuthIdentity from "./auth-identity.model.js";
import { AuthProvider } from "./auth.types.js";
import { createAuditLog } from "../audit/audit.service.js";
import { AuditAction, AuditStatus } from "../audit/audit.types.js";
import Session from "./session.model.js";

import { createHash, randomBytes } from "node:crypto";
type PublicUserRole = Exclude<UserRole, UserRole.ADMIN>;
const googleClient = new OAuth2Client(env.GOOGLE_CLIENT_ID);

export interface GoogleUserPayload {
  googleId: string;
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl?: string;
}

interface GoogleLoginInput {
  idToken: string;
  role?: PublicUserRole;
  preferredLanguage?: Locale;
  deviceName?: string;
  userAgent?: string;
  ipAddress?: string;
}
interface GoogleLoginResult {
  user: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    role: UserRole;
    adminRole: AdminRole | null;
    status: UserStatus;
    avatarUrl?: string;
  };
  session: {
    id: string;
    token: string;
    expiresAt: Date;
  };
}
async function recordGoogleLoginAudit(
  status: AuditStatus,
  reason: string,
  input: GoogleLoginInput,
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
        provider: AuthProvider.GOOGLE,
        reason,
      },
      ipAddress: input.ipAddress ?? null,
      userAgent: input.userAgent ?? null,
    });
  } catch (error) {
    // Audit failures must not change authentication behavior.
    console.error("Failed to record Google login audit event:", error);
  }
}
export async function verifyGoogleIdToken(
  idToken: string,
): Promise<GoogleUserPayload | null> {
  try {
    if (env.GOOGLE_CLIENT_ID === "disabled") return null;
    const ticket = await googleClient.verifyIdToken({
      idToken,
      audience: env.GOOGLE_CLIENT_ID,
    });

    const payload = ticket.getPayload();

    if (!payload || !payload.sub || !payload.email || !payload.email_verified) {
      return null;
    }

    return {
      googleId: payload.sub,
      email: payload.email.toLowerCase(),
      firstName: payload.given_name || "",
      lastName: payload.family_name || "",
      avatarUrl: payload.picture,
    };
  } catch {
    return null;
  }
}

export async function loginWithGoogle(
  input: GoogleLoginInput,
): Promise<GoogleLoginResult> {
  const googleUser = await verifyGoogleIdToken(input.idToken);

  if (!googleUser) {
    await recordGoogleLoginAudit(
      AuditStatus.FAILURE,
      "INVALID_GOOGLE_TOKEN",
      input,
    );

    throw new Error("INVALID_GOOGLE_TOKEN");
  }

  const mongoSession = await mongoose.startSession();

  try {
    const transactionResult: {
      loginResult: GoogleLoginResult | null;
      accountCreated: boolean;
    } = {
      loginResult: null,
      accountCreated: false,
    };
    let accountCreated = false;

    try {
      await mongoSession.withTransaction(async () => {
        transactionResult.loginResult = null;
        transactionResult.accountCreated = false;
        const existingIdentity = await AuthIdentity.findOne({
          provider: AuthProvider.GOOGLE,
          providerSubject: googleUser.googleId,
        }).session(mongoSession);

        let user;

        if (existingIdentity) {
          user = await User.findOne({
            _id: existingIdentity.userId,
            status: UserStatus.ACTIVE,
          }).session(mongoSession);

          if (!user) {
            throw new Error("ACCOUNT_NOT_ACTIVE");
          }
        } else {
          if (!input.role) {
            throw new Error("ROLE_SELECTION_REQUIRED");
          }

          const existingEmailUser = await User.findOne({
            email: googleUser.email,
          }).session(mongoSession);

          if (existingEmailUser) {
            throw new Error("ACCOUNT_LINKING_REQUIRED");
          }

          const [createdUser] = await User.create(
            [
              {
                firstName: googleUser.firstName || "FarmLand",
                lastName: googleUser.lastName || "User",
                email: googleUser.email,
                role: input.role,
                adminRole: null,
                status: UserStatus.ACTIVE,
                avatarUrl: googleUser.avatarUrl,
                isEmailVerified: true,
                isPhoneVerified: false,
                lastLoginAt: new Date(),
              },
            ],
            { session: mongoSession },
          );

          user = createdUser;
          transactionResult.accountCreated = true;

          // Create the default profile for the new Google user.
          const fullName = `${user.firstName} ${user.lastName}`.trim();

          await UserProfile.create(
            [
              {
                userId: user._id,
                firstName: user.firstName,
                lastName: user.lastName,
                displayName: fullName,
                avatarUrl: googleUser.avatarUrl ?? null,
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

          await AuthIdentity.create(
            [
              {
                userId: user._id,
                provider: AuthProvider.GOOGLE,
                providerSubject: googleUser.googleId,
                verifiedAt: new Date(),
              },
            ],
            { session: mongoSession },
          );
        }

        user.lastLoginAt = new Date();
        await user.save({ session: mongoSession });

        const rawToken = randomBytes(32).toString("base64url");

        const tokenHash = createHash("sha256").update(rawToken).digest("hex");

        const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

        const [createdSession] = await Session.create(
          [
            {
              userId: user._id,
              tokenHash,
              deviceName: input.deviceName || "Web Browser",
              userAgent: input.userAgent,
              ipAddress: input.ipAddress,
              expiresAt,
              lastSeenAt: new Date(),
            },
          ],
          { session: mongoSession },
        );

        transactionResult.loginResult = {
          user: {
            id: user._id.toString(),
            firstName: user.firstName,
            lastName: user.lastName,
            email: user.email!,
            role: user.role,
            adminRole: user.adminRole ?? null,
            status: user.status,
            avatarUrl: user.avatarUrl,
          },
          session: {
            id: createdSession._id.toString(),
            token: rawToken,
            expiresAt,
          },
        };
      });
    } catch (error) {
      const reason =
        error instanceof Error ? error.message : "GOOGLE_LOGIN_FAILED";

      const auditableFailures = new Set([
        "ACCOUNT_NOT_ACTIVE",
        "ROLE_SELECTION_REQUIRED",
        "ACCOUNT_LINKING_REQUIRED",
      ]);

      if (auditableFailures.has(reason)) {
        await recordGoogleLoginAudit(AuditStatus.FAILURE, reason, input);
      }

      throw error;
    }
    const loginResult = transactionResult.loginResult;

    if (!loginResult) {
      throw new Error("GOOGLE_LOGIN_FAILED");
    }

    await recordGoogleLoginAudit(
      AuditStatus.SUCCESS,
      transactionResult.accountCreated ? "ACCOUNT_CREATED" : "LOGIN_SUCCESS",
      input,
      {
        id: new Types.ObjectId(loginResult.user.id),
        role: loginResult.user.role,
      },
    );

    return loginResult;
  } finally {
    await mongoSession.endSession();
  }
}

export async function linkGoogleAccount(
  userId: Types.ObjectId,
  idToken: string,
): Promise<void> {
  const googleUser = await verifyGoogleIdToken(idToken);

  if (!googleUser) {
    throw new Error("INVALID_GOOGLE_TOKEN");
  }

  const mongoSession = await mongoose.startSession();

  try {
    await mongoSession.withTransaction(async () => {
      // Find the authenticated FarmLand user.
      const user = await User.findOne({
        _id: userId,
        status: UserStatus.ACTIVE,
      }).session(mongoSession);

      if (!user) {
        throw new Error("ACCOUNT_NOT_FOUND");
      }

      // The verified Google email must match the FarmLand email.
      if (
        !user.email ||
        user.email.toLowerCase() !== googleUser.email.toLowerCase()
      ) {
        throw new Error("GOOGLE_EMAIL_MISMATCH");
      }

      // Check whether this Google identity is already linked.
      const existingGoogleIdentity = await AuthIdentity.findOne({
        provider: AuthProvider.GOOGLE,
        providerSubject: googleUser.googleId,
      }).session(mongoSession);

      if (existingGoogleIdentity) {
        if (existingGoogleIdentity.userId.toString() === userId.toString()) {
          throw new Error("GOOGLE_ALREADY_LINKED");
        }

        throw new Error("GOOGLE_ACCOUNT_ALREADY_LINKED");
      }

      // Check whether this FarmLand user already has a Google identity.
      const userGoogleIdentity = await AuthIdentity.findOne({
        userId,
        provider: AuthProvider.GOOGLE,
      }).session(mongoSession);

      if (userGoogleIdentity) {
        throw new Error("GOOGLE_PROVIDER_ALREADY_CONNECTED");
      }

      // Link the verified Google identity.
      await AuthIdentity.create(
        [
          {
            userId,
            provider: AuthProvider.GOOGLE,
            providerSubject: googleUser.googleId,
            verifiedAt: new Date(),
          },
        ],
        {
          session: mongoSession,
        },
      );
    });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      const keyPattern = error.keyPattern;

      // Google identity is already linked to an account.
      if (keyPattern?.providerSubject) {
        const existingIdentity = await AuthIdentity.findOne({
          provider: AuthProvider.GOOGLE,
          providerSubject: googleUser.googleId,
        }).select("userId");

        if (existingIdentity) {
          if (existingIdentity.userId.equals(userId)) {
            throw new Error("GOOGLE_ALREADY_LINKED");
          }

          throw new Error("GOOGLE_ACCOUNT_ALREADY_LINKED");
        }
      }

      // This user already has a Google identity.
      if (keyPattern?.userId) {
        throw new Error("GOOGLE_PROVIDER_ALREADY_CONNECTED");
      }
    }

    throw error;
  } finally {
    await mongoSession.endSession();
  }
}
function isDuplicateKeyError(error: unknown): error is {
  code: number;
  keyPattern?: Record<string, number>;
} {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  );
}
