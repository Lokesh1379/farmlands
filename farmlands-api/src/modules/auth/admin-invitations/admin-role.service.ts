import mongoose, { Types } from "mongoose";

import User from "../../users/user.model.js";
import { UserRole, UserStatus } from "../../users/user.types.js";

import { AdminRole, Permission } from "../permissions/permission.types.js";

import { revokeAllUserSessions } from "../session.service.js";
import { sanitizeAuditLogInput } from "../../audit/audit.service.js";
import { AuditLog } from "../../audit/audit.model.js";
import { AuditAction, AuditStatus } from "../../audit/audit.types.js";

export class AdminRoleManagementError extends Error {
  constructor(
    message: string,
    public readonly code: string,
  ) {
    super(message);
    this.name = "AdminRoleManagementError";
  }
}

interface UpdateAdminRoleServiceInput {
  targetUserId: string;
  performedBy: string;
  adminRole: AdminRole;
  ipAddress?: string;
  userAgent?: string;
}

export async function updateAdminRole(input: UpdateAdminRoleServiceInput) {
  if (
    !Types.ObjectId.isValid(input.targetUserId) ||
    !Types.ObjectId.isValid(input.performedBy)
  ) {
    throw new AdminRoleManagementError(
      "Invalid administrator ID",
      "INVALID_USER_ID",
    );
  }

  if (input.targetUserId === input.performedBy) {
    throw new AdminRoleManagementError(
      "SUPER_ADMIN cannot modify their own administrative role",
      "SELF_ROLE_MODIFICATION_NOT_ALLOWED",
    );
  }

  if (input.adminRole === AdminRole.SUPER_ADMIN) {
    throw new AdminRoleManagementError(
      "SUPER_ADMIN cannot be assigned through role management",
      "SUPER_ADMIN_ASSIGNMENT_NOT_ALLOWED",
    );
  }

  const mongoSession = await mongoose.startSession();

  try {
    let result:
      | {
          id: string;
          firstName: string;
          lastName: string;
          email?: string;
          role: UserRole;
          adminRole: AdminRole | null;
          status: UserStatus;
        }
      | undefined;

    await mongoSession.withTransaction(async () => {
      const superAdmin = await User.findOne({
        _id: input.performedBy,
        role: UserRole.ADMIN,
        adminRole: AdminRole.SUPER_ADMIN,
        status: UserStatus.ACTIVE,
      })
        .select("_id")
        .session(mongoSession);

      if (!superAdmin) {
        throw new AdminRoleManagementError(
          "Only an active SUPER_ADMIN can manage administrator roles",
          "ADMIN_ACCESS_REQUIRED",
        );
      }

      const existingUser = await User.findOne({
        _id: input.targetUserId,
        role: UserRole.ADMIN,
      })
        .select("_id adminRole")
        .session(mongoSession);

      if (!existingUser) {
        throw new AdminRoleManagementError(
          "The selected user is not an administrator",
          "ADMIN_NOT_FOUND",
        );
      }

      if (existingUser.adminRole === AdminRole.SUPER_ADMIN) {
        throw new AdminRoleManagementError(
          "SUPER_ADMIN accounts are protected from ordinary role management",
          "SUPER_ADMIN_PROTECTED",
        );
      }

      const previousAdminRole = existingUser.adminRole ?? null;

      const updatedUser = await User.findOneAndUpdate(
        {
          _id: existingUser._id,
          role: UserRole.ADMIN,
          adminRole: { $ne: AdminRole.SUPER_ADMIN },
        },
        {
          $set: {
            adminRole: input.adminRole,
          },
        },
        {
          returnDocument: "after",
          runValidators: true,
          session: mongoSession,
        },
      ).select("_id firstName lastName email role adminRole status");

      if (!updatedUser) {
        throw new AdminRoleManagementError(
          "Administrator role could not be updated",
          "ADMIN_ROLE_UPDATE_FAILED",
        );
      }

      await revokeAllUserSessions(updatedUser._id, mongoSession);

      const auditInput = sanitizeAuditLogInput({
        actor: {
          userId: superAdmin._id,
          role: UserRole.ADMIN,
        },

        action: AuditAction.ADMIN_ROLE_UPDATED,

        target: {
          resourceType: "USER",
          resourceId: updatedUser._id,
        },

        status: AuditStatus.SUCCESS,

        previousValue: {
          adminRole: previousAdminRole,
        },

        newValue: {
          adminRole: updatedUser.adminRole,
        },

        metadata: {
          permission: Permission.ROLES_MANAGE,
        },

        ipAddress: input.ipAddress ?? null,
        userAgent: input.userAgent ?? null,
      });

      await AuditLog.create([auditInput], {
        session: mongoSession,
      });
      result = {
        id: updatedUser._id.toString(),
        firstName: updatedUser.firstName,
        lastName: updatedUser.lastName,
        email: updatedUser.email,
        role: updatedUser.role,
        adminRole: updatedUser.adminRole ?? null,
        status: updatedUser.status,
      };
    });

    if (!result) {
      throw new Error("Administrator role update transaction failed");
    }

    return result;
  } finally {
    await mongoSession.endSession();
  }
}
