import mongoose, { Types } from "mongoose";

import User from "../../users/user.model.js";
import { UserRole, UserStatus } from "../../users/user.types.js";
import UserProfile from "../../user-profiles/user-profile.model.js";
import AuthIdentity from "../auth-identity.model.js";
import { AuthProvider } from "../auth.types.js";

import { hashPassword } from "../password.service.js";
import { createSession } from "../session.service.js";

import AdminInvitation from "./admin-invitation.model.js";
import { hashAdminInvitationToken } from "./admin-invitation-token.service.js";
import { createAuditLog } from "../../audit/audit.service.js";
import { AuditAction, AuditStatus } from "../../audit/audit.types.js";

interface AcceptAdminInvitationInput {
  token: string;
  password: string;
  userAgent?: string;
  ipAddress?: string;
}

export class AdminInvitationAcceptanceError extends Error {
  constructor(
    message: string,
    public readonly code: string,
  ) {
    super(message);
    this.name = "AdminInvitationAcceptanceError";
  }
}

const ADMIN_SESSION_DURATION_DAYS = 7;

export async function acceptAdminInvitation(input: AcceptAdminInvitationInput) {
  const tokenHash = hashAdminInvitationToken(input.token);

  // Hash the password before starting the database transaction.
  const passwordHash = await hashPassword(input.password);

  const mongoSession = await mongoose.startSession();

  const userId = new Types.ObjectId();
  const now = new Date();

  try {
    const result = await mongoSession.withTransaction(async () => {
      // Find a valid, unused and non-revoked invitation.
      const invitation = await AdminInvitation.findOne({
        tokenHash,
        acceptedAt: null,
        revokedAt: null,
        expiresAt: { $gt: now },
      }).session(mongoSession);

      if (!invitation) {
        throw new AdminInvitationAcceptanceError(
          "Invitation is invalid, expired, revoked or already accepted",
          "INVITATION_INVALID",
        );
      }

      // Never silently convert an existing FarmLand account.
      const existingUser = await User.exists({
        email: invitation.email,
      }).session(mongoSession);

      if (existingUser) {
        throw new AdminInvitationAcceptanceError(
          "An account with this email already exists",
          "INVITATION_ACCOUNT_CONFLICT",
        );
      }

      // Atomically consume the invitation.
      const consumedInvitation = await AdminInvitation.findOneAndUpdate(
        {
          _id: invitation._id,
          tokenHash,
          acceptedAt: null,
          revokedAt: null,
          expiresAt: { $gt: now },
        },
        {
          $set: {
            acceptedAt: now,
            acceptedUserId: userId,
          },
        },
        {
          returnDocument: "after",
          session: mongoSession,
        },
      );

      if (!consumedInvitation) {
        throw new AdminInvitationAcceptanceError(
          "Invitation is invalid, expired, revoked or already accepted",
          "INVITATION_INVALID",
        );
      }

      // Create the dedicated administrator account.
      const [user] = await User.create(
        [
          {
            _id: userId,
            firstName: invitation.firstName,
            lastName: invitation.lastName,
            email: invitation.email,
            role: UserRole.ADMIN,
            adminRole: invitation.adminRole,
            status: UserStatus.ACTIVE,
            isEmailVerified: true,
            isPhoneVerified: false,
          },
        ],
        {
          session: mongoSession,
        },
      );
      // Create the administrator's default profile.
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
            preferredLanguage: "en",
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
      // Create the email/password authentication identity.
      await AuthIdentity.create(
        [
          {
            userId: user._id,
            provider: AuthProvider.EMAIL_PASSWORD,
            providerSubject: invitation.email,
            passwordHash,
            verifiedAt: now,
          },
        ],
        {
          session: mongoSession,
        },
      );

      return {
        id: user._id.toString(),
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        role: user.role,
        adminRole: user.adminRole,
        status: user.status,
        isEmailVerified: user.isEmailVerified,
        invitationId: invitation._id,
      };
    });

    if (!result) {
      throw new Error("Administrator account creation failed");
    }
    // Record successful administrator invitation acceptance.
    // Audit failure must not interrupt account creation.
    try {
      await createAuditLog({
        actor: {
          userId,
          role: UserRole.ADMIN,
        },
        action: AuditAction.ADMIN_INVITATION_ACCEPTED,
        target: {
          resourceType: "ADMIN_INVITATION",
          resourceId: result.invitationId,
        },
        status: AuditStatus.SUCCESS,
        newValue: {
          adminRole: result.adminRole,
        },
        metadata: {
          reason: "ADMIN_INVITATION_ACCEPTED",
          provider: AuthProvider.EMAIL_PASSWORD,
        },
        ipAddress: input.ipAddress ?? null,
        userAgent: input.userAgent ?? null,
      });
    } catch (auditError) {
      console.error(
        "Admin invitation acceptance audit logging failed:",
        auditError,
      );
    }
    // Create the session only after the transaction commits.
    const session = await createSession({
      userId,
      userAgent: input.userAgent,
      ipAddress: input.ipAddress,
      expiresAt: new Date(
        Date.now() + ADMIN_SESSION_DURATION_DAYS * 24 * 60 * 60 * 1000,
      ),
    });

    return {
      user: result,
      session,
    };
  } finally {
    await mongoSession.endSession();
  }
}
