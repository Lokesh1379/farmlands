import type { FastifyReply, FastifyRequest } from "fastify";

import { UserRole, UserStatus } from "../users/user.types.js";

import { AdminRole, Permission } from "./permissions/permission.types.js";

import {
  hasPermission,
  hasAdminPermission,
} from "./permissions/permission.utils.js";

import { isRoleVerified } from "../verification/verification.service.js";
/**
 * Restrict access to users with one of the specified roles.
 *
 * Must be used after requireAuth().
 */
export function requireRole(...allowedRoles: UserRole[]) {
  return async (
    request: FastifyRequest,
    reply: FastifyReply,
  ): Promise<void> => {
    if (!request.user) {
      return reply.code(401).send({
        success: false,
        message: "Authentication required",
        error: {
          code: "AUTH_REQUIRED",
        },
      });
    }

    if (!allowedRoles.includes(request.user.role)) {
      return reply.code(403).send({
        success: false,
        message: "You do not have permission to access this resource",
        error: {
          code: "ROLE_NOT_ALLOWED",
        },
      });
    }
  };
}
/**
 * Restrict access based on the user's assigned permissions.
 *
 * Must be used after requireAuth().
 */
export function requirePermission(...requiredPermissions: Permission[]) {
  return async (
    request: FastifyRequest,
    reply: FastifyReply,
  ): Promise<void> => {
    if (!request.user) {
      return reply.code(401).send({
        success: false,
        message: "Authentication required",
        error: {
          code: "AUTH_REQUIRED",
        },
      });
    }

    const hasAccess = requiredPermissions.every((permission) =>
      hasPermission(request.user!.role, permission),
    );

    if (!hasAccess) {
      return reply.code(403).send({
        success: false,
        message: "You do not have permission to perform this action",
        error: {
          code: "PERMISSION_DENIED",
        },
      });
    }
  };
}

/**
 * Restrict access to active accounts only.
 *
 * Must be used after requireAuth().
 */
export function requireActiveAccount() {
  return async (
    request: FastifyRequest,
    reply: FastifyReply,
  ): Promise<void> => {
    if (!request.user) {
      return reply.code(401).send({
        success: false,
        message: "Authentication required",
        error: {
          code: "AUTH_REQUIRED",
        },
      });
    }

    if (request.user.status !== UserStatus.ACTIVE) {
      return reply.code(403).send({
        success: false,
        message: "Your account is not active",
        error: {
          code: "ACCOUNT_NOT_ACTIVE",
        },
      });
    }
  };
}
/**
 * Restrict access to users whose role verification
 * has been approved.
 *
 * Must be used after requireAuth().
 */
export function requireVerifiedRole(role: UserRole) {
  return async (
    request: FastifyRequest,
    reply: FastifyReply,
  ): Promise<void> => {
    if (!request.user) {
      return reply.code(401).send({
        success: false,
        message: "Authentication required",
        error: { code: "AUTH_REQUIRED" },
      });
    }

    if (request.user.role !== role) {
      return reply.code(403).send({
        success: false,
        message: "You do not have permission to access this resource",
        error: { code: "ROLE_NOT_ALLOWED" },
      });
    }

    const verified = await isRoleVerified(request.user._id, role);

    if (!verified) {
      return reply.code(403).send({
        success: false,
        message: "Your account role has not been verified",
        error: { code: "ROLE_NOT_VERIFIED" },
      });
    }
  };
} /**
 * Restrict access to administrators with the required permission.
 *
 * Must be used after requireAuth().
 */
export function requireAdminPermission(...requiredPermissions: Permission[]) {
  return async (
    request: FastifyRequest,
    reply: FastifyReply,
  ): Promise<void> => {
    const user = request.user;

    if (!user) {
      return reply.code(401).send({
        success: false,
        message: "Authentication required",
        error: {
          code: "AUTH_REQUIRED",
        },
      });
    }

    if (user.role !== UserRole.ADMIN || !user.adminRole) {
      return reply.code(403).send({
        success: false,
        message: "Administrator access required",
        error: {
          code: "ADMIN_ACCESS_REQUIRED",
        },
      });
    }

    const adminRole: AdminRole = user.adminRole;

    const hasAccess = requiredPermissions.every((permission) =>
      hasAdminPermission(adminRole, permission),
    );

    if (!hasAccess) {
      return reply.code(403).send({
        success: false,
        message: "You do not have permission to perform this action",
        error: {
          code: "PERMISSION_DENIED",
        },
      });
    }
  };
}
