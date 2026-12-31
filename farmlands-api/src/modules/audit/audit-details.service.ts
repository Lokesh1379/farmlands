import { Types } from "mongoose";

import { AuditLog } from "./audit.model.js";
import { AuditAction, AuditStatus } from "./audit.types.js";

export class AuditLogDetailsError extends Error {
  constructor(
    message: string,
    public readonly code: string,
  ) {
    super(message);
    this.name = "AuditLogDetailsError";
  }
}

export interface AuditLogDetails {
  id: string;
  actor: {
    userId: string | null;
    role: string | null;
  };
  action: AuditAction;
  target: {
    resourceType: string;
    resourceId: string | null;
  };
  status: AuditStatus;
  previousValue?: Record<string, unknown> | null;
  newValue?: Record<string, unknown> | null;
  metadata?: Record<string, unknown> | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  createdAt: Date;
}

export async function getAuditLogById(
  auditLogId: string,
): Promise<AuditLogDetails> {
  if (!Types.ObjectId.isValid(auditLogId)) {
    throw new AuditLogDetailsError(
      "Invalid audit log ID",
      "INVALID_AUDIT_LOG_ID",
    );
  }

  const log = await AuditLog.findById(auditLogId).lean();

  if (!log) {
    throw new AuditLogDetailsError(
      "Audit log not found",
      "AUDIT_LOG_NOT_FOUND",
    );
  }

  return {
    id: log._id.toString(),

    actor: {
      userId: log.actor.userId?.toString() ?? null,
      role: log.actor.role ?? null,
    },

    action: log.action,

    target: {
      resourceType: log.target.resourceType,
      resourceId: log.target.resourceId?.toString() ?? null,
    },

    status: log.status,

    previousValue: log.previousValue,
    newValue: log.newValue,
    metadata: log.metadata,

    ipAddress: log.ipAddress,
    userAgent: log.userAgent,

    createdAt: log.createdAt,
  };
}
