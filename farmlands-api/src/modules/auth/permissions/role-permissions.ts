import { UserRole } from "../../users/user.types.js";
import {
  AdminRole,
  AdminRolePermissions,
  Permission,
  RolePermissions,
} from "./permission.types.js";

export const ROLE_PERMISSIONS: RolePermissions = {
  [UserRole.FARMER]: [
    Permission.PROFILE_READ,
    Permission.PROFILE_UPDATE,

    Permission.MARKETPLACE_READ,

    Permission.PRODUCTS_CREATE,
    Permission.PRODUCTS_READ,
    Permission.PRODUCTS_UPDATE,
    Permission.PRODUCTS_DELETE,

    Permission.PROCUREMENT_READ,

    Permission.DEMANDS_READ,

    Permission.DONATIONS_CREATE,
    Permission.DONATIONS_READ,

    Permission.EXPERIENCES_CREATE,
    Permission.EXPERIENCES_READ,
    Permission.EXPERIENCES_UPDATE,
    Permission.EXPERIENCES_BOOK,
    Permission.EXPERIENCES_MANAGE,

    Permission.ORDERS_READ,
    Permission.ORDERS_UPDATE,
  ],

  [UserRole.CUSTOMER]: [
    Permission.PROFILE_READ,
    Permission.PROFILE_UPDATE,

    Permission.MARKETPLACE_READ,

    Permission.PRODUCTS_READ,

    Permission.ORDERS_CREATE,
    Permission.ORDERS_READ,
    Permission.ORDERS_CANCEL,

    Permission.EXPERIENCES_READ,
    Permission.EXPERIENCES_BOOK,
  ],

  [UserRole.FACTORY]: [
    Permission.PROFILE_READ,
    Permission.PROFILE_UPDATE,

    Permission.MARKETPLACE_READ,

    Permission.PRODUCTS_READ,

    Permission.ORDERS_CREATE,
    Permission.ORDERS_READ,
    Permission.ORDERS_UPDATE,

    Permission.PROCUREMENT_CREATE,
    Permission.PROCUREMENT_READ,
    Permission.PROCUREMENT_UPDATE,

    Permission.DEMANDS_CREATE,
    Permission.DEMANDS_READ,
    Permission.DEMANDS_UPDATE,

    Permission.EXPERIENCES_READ,
    Permission.EXPERIENCES_BOOK,
  ],

  [UserRole.EXPERT]: [
    Permission.PROFILE_READ,
    Permission.PROFILE_UPDATE,

    Permission.MARKETPLACE_READ,

    Permission.PRODUCTS_READ,

    Permission.EXPERIENCES_READ,
    Permission.EXPERIENCES_BOOK,

    Permission.EXPERTISE_MANAGE,
  ],

  [UserRole.ORGANIZATION]: [
    Permission.PROFILE_READ,
    Permission.PROFILE_UPDATE,

    Permission.MARKETPLACE_READ,

    Permission.PRODUCTS_READ,

    Permission.DONATIONS_READ,
    Permission.DONATIONS_RESERVE,
    Permission.DONATIONS_MANAGE,

    Permission.EXPERIENCES_READ,
    Permission.EXPERIENCES_BOOK,
  ],

  [UserRole.ADMIN]: [],
};

/**
 * Admin-specific permissions.
 *
 * These permissions apply only to ADMIN accounts
 * with the corresponding AdminRole.
 */
export const ADMIN_ROLE_PERMISSIONS: AdminRolePermissions = {
  [AdminRole.SUPER_ADMIN]: Object.values(Permission),

  [AdminRole.OPERATIONS_ADMIN]: [
    Permission.USERS_READ,
    Permission.USERS_MANAGE,
    Permission.USERS_SUSPEND,
    Permission.MARKETPLACE_READ,
    Permission.VERIFICATION_READ,
    Permission.VERIFICATION_MANAGE,
  ],

  [AdminRole.FINANCE_ADMIN]: [Permission.USERS_READ, Permission.ORDERS_READ],

  [AdminRole.SUPPORT_ADMIN]: [Permission.USERS_READ, Permission.PROFILE_READ],

  [AdminRole.CONTENT_MODERATOR]: [
    Permission.MARKETPLACE_READ,
    Permission.MARKETPLACE_MODERATE,
    Permission.PRODUCTS_READ,
  ],

  [AdminRole.EXPERT_MANAGER]: [
    Permission.PROFILE_READ,
    Permission.EXPERTISE_MANAGE,
    Permission.VERIFICATION_READ,
    Permission.VERIFICATION_MANAGE,
  ],
};
