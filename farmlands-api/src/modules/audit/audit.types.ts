import type { Types } from "mongoose";

/**
 * Supported audit action categories.
 */
export enum AuditAction {
  // Authentication
  USER_REGISTERED = "USER_REGISTERED",
  USER_LOGIN = "USER_LOGIN",
  USER_LOGOUT = "USER_LOGOUT",
  USER_LOGOUT_ALL = "USER_LOGOUT_ALL",
  PASSWORD_CHANGED = "PASSWORD_CHANGED",
  PASSWORD_RESET = "PASSWORD_RESET",

  // User management
  USER_UPDATED = "USER_UPDATED",
  USER_SUSPENDED = "USER_SUSPENDED",
  USER_ACTIVATED = "USER_ACTIVATED",
  USER_DEACTIVATED = "USER_DEACTIVATED",

  // Administrator management
  ADMIN_INVITED = "ADMIN_INVITED",
  ADMIN_INVITATION_ACCEPTED = "ADMIN_INVITATION_ACCEPTED",
  ADMIN_ROLE_UPDATED = "ADMIN_ROLE_UPDATED",

  // Account verification
  VERIFICATION_SUBMITTED = "VERIFICATION_SUBMITTED",
  VERIFICATION_APPROVED = "VERIFICATION_APPROVED",
  VERIFICATION_REJECTED = "VERIFICATION_REJECTED",

  // General
  RESOURCE_CREATED = "RESOURCE_CREATED",
  RESOURCE_UPDATED = "RESOURCE_UPDATED",
  RESOURCE_DELETED = "RESOURCE_DELETED",
}

/**
 * Result of an audited operation.
 */
export enum AuditStatus {
  SUCCESS = "SUCCESS",
  FAILURE = "FAILURE",
}

/**
 * Audit log actor information.
 */
export interface IAuditActor {
  userId?: Types.ObjectId | null;
  role?: string | null;
}

/**
 * Audit log target information.
 */
export interface IAuditTarget {
  resourceType: string;
  resourceId?: Types.ObjectId | null;
}

/**
 * Audit log document.
 */
export interface IAuditLog {
  actor: IAuditActor;
  action: AuditAction;
  target: IAuditTarget;
  status: AuditStatus;
  previousValue?: Record<string, unknown> | null;
  newValue?: Record<string, unknown> | null;
  metadata?: Record<string, unknown> | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  createdAt: Date;
}

/**
 * Input used to create an audit log.
 */
export interface CreateAuditLogInput {
  actor: IAuditActor;
  action: AuditAction;
  target: IAuditTarget;
  status: AuditStatus;
  previousValue?: Record<string, unknown> | null;
  newValue?: Record<string, unknown> | null;
  metadata?: Record<string, unknown> | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}
