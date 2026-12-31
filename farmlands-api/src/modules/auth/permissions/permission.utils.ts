import { UserRole } from "../../users/user.types.js";
import { AdminRole, Permission } from "./permission.types.js";
import {
  ADMIN_ROLE_PERMISSIONS,
  ROLE_PERMISSIONS,
} from "./role-permissions.js";

/**
 * Check whether a platform role has a permission.
 */
export function hasPermission(role: UserRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

/**
 * Check whether an admin role has a permission.
 */
export function hasAdminPermission(
  adminRole: AdminRole,
  permission: Permission,
): boolean {
  return ADMIN_ROLE_PERMISSIONS[adminRole].includes(permission);
}

/**
 * Check whether a platform role has every requested permission.
 */
export function hasAllPermissions(
  role: UserRole,
  permissions: Permission[],
): boolean {
  return permissions.every((permission) => hasPermission(role, permission));
}

/**
 * Check whether a platform role has at least one requested permission.
 */
export function hasAnyPermission(
  role: UserRole,
  permissions: Permission[],
): boolean {
  return permissions.some((permission) => hasPermission(role, permission));
}
