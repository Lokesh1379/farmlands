import { UserRole } from "../../users/user.types.js";

/**
 * Platform permissions.
 *
 * Format: resource:action
 */
export const Permission = {
  PROFILE_READ: "profile:read",
  PROFILE_UPDATE: "profile:update",

  PRODUCTS_CREATE: "products:create",
  PRODUCTS_READ: "products:read",
  PRODUCTS_UPDATE: "products:update",
  PRODUCTS_DELETE: "products:delete",

  ORDERS_CREATE: "orders:create",
  ORDERS_READ: "orders:read",
  ORDERS_UPDATE: "orders:update",
  ORDERS_CANCEL: "orders:cancel",

  PROCUREMENT_CREATE: "procurement:create",
  PROCUREMENT_READ: "procurement:read",
  PROCUREMENT_UPDATE: "procurement:update",

  DEMANDS_CREATE: "demands:create",
  DEMANDS_READ: "demands:read",
  DEMANDS_UPDATE: "demands:update",

  DONATIONS_CREATE: "donations:create",
  DONATIONS_READ: "donations:read",
  DONATIONS_MANAGE: "donations:manage",
  DONATIONS_RESERVE: "donations:reserve",

  EXPERIENCES_CREATE: "experiences:create",
  EXPERIENCES_READ: "experiences:read",
  EXPERIENCES_UPDATE: "experiences:update",
  EXPERIENCES_BOOK: "experiences:book",
  EXPERIENCES_MANAGE: "experiences:manage",

  EXPERTISE_MANAGE: "expertise:manage",

  USERS_READ: "users:read",
  USERS_MANAGE: "users:manage",
  USERS_SUSPEND: "users:suspend",

  ROLES_READ: "roles:read",
  ROLES_MANAGE: "roles:manage",

  MARKETPLACE_READ: "marketplace:read",
  MARKETPLACE_MODERATE: "marketplace:moderate",

  VERIFICATION_READ: "verification:read",
  VERIFICATION_MANAGE: "verification:manage",

  AUDIT_LOGS_READ: "audit_logs:read",
} as const;

export type Permission = (typeof Permission)[keyof typeof Permission];

/**
 * Maps platform roles to their allowed permissions.
 */
export type RolePermissions = Record<UserRole, Permission[]>;

/**
 * Admin-specific permission groups.
 */
export enum AdminRole {
  SUPER_ADMIN = "SUPER_ADMIN",
  OPERATIONS_ADMIN = "OPERATIONS_ADMIN",
  FINANCE_ADMIN = "FINANCE_ADMIN",
  SUPPORT_ADMIN = "SUPPORT_ADMIN",
  CONTENT_MODERATOR = "CONTENT_MODERATOR",
  EXPERT_MANAGER = "EXPERT_MANAGER",
}

/**
 * Maps admin roles to administrative permissions.
 */
export type AdminRolePermissions = Record<AdminRole, Permission[]>;
