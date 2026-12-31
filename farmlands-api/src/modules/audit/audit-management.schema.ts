import { z } from "zod";

import { AuditAction, AuditStatus } from "./audit.types.js";

export const getAuditLogsSchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),

    limit: z.coerce.number().int().min(1).max(100).default(10),

    action: z.nativeEnum(AuditAction).optional(),

    status: z.nativeEnum(AuditStatus).optional(),

    actorId: z
      .string()
      .regex(/^[a-f\d]{24}$/i, "Invalid actor ID")
      .optional(),

    targetId: z
      .string()
      .regex(/^[a-f\d]{24}$/i, "Invalid target ID")
      .optional(),

    startDate: z.coerce.date().optional(),

    endDate: z.coerce.date().optional(),
  })
  .strict()
  .refine(
    (data) =>
      !data.startDate || !data.endDate || data.startDate <= data.endDate,
    {
      message: "Start date must be before or equal to end date",
      path: ["startDate"],
    },
  );

export type GetAuditLogsInput = z.infer<typeof getAuditLogsSchema>;

export const auditLogIdParamsSchema = z
  .object({
    auditLogId: z.string().regex(/^[a-f\d]{24}$/i, "Invalid audit log ID"),
  })
  .strict();

export type AuditLogIdParams = z.infer<typeof auditLogIdParamsSchema>;
