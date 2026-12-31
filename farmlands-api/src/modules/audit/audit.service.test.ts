import { describe, expect, it } from "vitest";
import { Types } from "mongoose";

import { sanitizeAuditLogInput } from "./audit.service.js";
import { AuditAction, AuditStatus } from "./audit.types.js";

describe("sanitizeAuditLogInput", () => {
  it("should redact sensitive data from all audit value fields", () => {
    const userId = new Types.ObjectId();

    const input = {
      actor: {
        userId,
        role: "ADMIN",
      },
      action: AuditAction.ADMIN_ROLE_UPDATED,
      target: {
        resourceType: "USER",
        resourceId: new Types.ObjectId(),
      },
      status: AuditStatus.SUCCESS,
      previousValue: {
        passwordHash: "old-secret",
        adminRole: "OPERATIONS_ADMIN",
      },
      newValue: {
        password: "new-secret",
        adminRole: "FINANCE_ADMIN",
      },
      metadata: {
        permission: "roles:manage",
        sessionToken: "sensitive-token",
      },
      ipAddress: "127.0.0.1",
      userAgent: "PostmanRuntime",
    };

    const result = sanitizeAuditLogInput(input);

    expect(result.previousValue).toEqual({
      passwordHash: "[REDACTED]",
      adminRole: "OPERATIONS_ADMIN",
    });

    expect(result.newValue).toEqual({
      password: "[REDACTED]",
      adminRole: "FINANCE_ADMIN",
    });

    expect(result.metadata).toEqual({
      permission: "roles:manage",
      sessionToken: "[REDACTED]",
    });

    expect(result.actor.userId).toBe(userId);
  });

  it("should normalize optional audit values to null", () => {
    const input = {
      actor: {},
      action: AuditAction.ADMIN_ROLE_UPDATED,
      target: {
        resourceType: "USER",
      },
      status: AuditStatus.SUCCESS,
    };

    const result = sanitizeAuditLogInput(input);

    expect(result.actor.userId).toBeNull();
    expect(result.actor.role).toBeNull();
    expect(result.target.resourceId).toBeNull();
    expect(result.previousValue).toBeNull();
    expect(result.newValue).toBeNull();
    expect(result.metadata).toBeNull();
    expect(result.ipAddress).toBeNull();
    expect(result.userAgent).toBeNull();
  });
});
