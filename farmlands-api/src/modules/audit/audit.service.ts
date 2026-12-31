import { AuditLog } from "./audit.model.js";
import type { CreateAuditLogInput } from "./audit.types.js";
import { redactSensitiveData } from "./audit-redaction.utils.js";

export function sanitizeAuditLogInput(
  input: CreateAuditLogInput,
): CreateAuditLogInput {
  return {
    ...input,

    actor: {
      userId: input.actor.userId ?? null,
      role: input.actor.role ?? null,
    },

    target: {
      resourceType: input.target.resourceType,
      resourceId: input.target.resourceId ?? null,
    },

    previousValue: redactSensitiveData(input.previousValue ?? null),

    newValue: redactSensitiveData(input.newValue ?? null),

    metadata: redactSensitiveData(input.metadata ?? null),

    ipAddress: input.ipAddress ?? null,
    userAgent: input.userAgent ?? null,
  };
}

export async function createAuditLog(
  input: CreateAuditLogInput,
): Promise<void> {
  const sanitizedInput = sanitizeAuditLogInput(input);

  await AuditLog.create(sanitizedInput);
}
