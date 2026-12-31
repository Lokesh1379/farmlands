import { Types } from "mongoose";

import { AuditLog } from "./audit.model.js";
import { AuditAction, AuditStatus, type IAuditLog } from "./audit.types.js";

export interface GetAuditLogsInput {
  page?: number;
  limit?: number;
  action?: AuditAction;
  status?: AuditStatus;
  actorId?: string;
  targetId?: string;
  startDate?: Date;
  endDate?: Date;
}

export interface AuditLogListItem {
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

export interface GetAuditLogsResult {
  auditLogs: AuditLogListItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
}

export async function getAuditLogs(
  input: GetAuditLogsInput = {},
): Promise<GetAuditLogsResult> {
  const page = Math.max(1, Math.floor(input.page ?? 1));
  const limit = Math.min(100, Math.max(1, Math.floor(input.limit ?? 10)));

  const skip = (page - 1) * limit;

  const filter: Record<string, unknown> = {};

  if (input.action) {
    filter.action = input.action;
  }

  if (input.status) {
    filter.status = input.status;
  }

  if (input.actorId) {
    if (!Types.ObjectId.isValid(input.actorId)) {
      throw new Error("Invalid actor ID");
    }

    filter["actor.userId"] = new Types.ObjectId(input.actorId);
  }

  if (input.targetId) {
    if (!Types.ObjectId.isValid(input.targetId)) {
      throw new Error("Invalid target ID");
    }

    filter["target.resourceId"] = new Types.ObjectId(input.targetId);
  }

  if (input.startDate || input.endDate) {
    const createdAtFilter: Record<string, Date> = {};

    if (input.startDate) {
      createdAtFilter.$gte = input.startDate;
    }

    if (input.endDate) {
      createdAtFilter.$lte = input.endDate;
    }

    filter.createdAt = createdAtFilter;
  }

  const [logs, total] = await Promise.all([
    AuditLog.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),

    AuditLog.countDocuments(filter),
  ]);

  const auditLogs: AuditLogListItem[] = logs.map((log) => ({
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
  }));

  const totalPages = Math.ceil(total / limit);

  return {
    auditLogs,
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasNextPage: page < totalPages,
      hasPreviousPage: page > 1,
    },
  };
}
