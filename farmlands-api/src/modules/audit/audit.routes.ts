import type { FastifyPluginAsync } from "fastify";

import { UserRole } from "../users/user.types.js";
import { AdminRole } from "../auth/permissions/permission.types.js";
import { requireAuth } from "../auth/auth.middleware.js";

import { getAuditLogs } from "./audit-management.service.js";
import { getAuditLogsSchema } from "./audit-management.schema.js";
import { auditLogIdParamsSchema } from "./audit-management.schema.js";

import {
  getAuditLogById,
  AuditLogDetailsError,
} from "./audit-details.service.js";
const auditRoutes: FastifyPluginAsync = async (app) => {
  app.get(
    "/",
    {
      preHandler: [requireAuth],
    },
    async (request, reply) => {
      const currentUser = request.user;

      if (
        !currentUser ||
        currentUser.role !== UserRole.ADMIN ||
        currentUser.adminRole !== AdminRole.SUPER_ADMIN
      ) {
        return reply.code(403).send({
          success: false,
          message: "SUPER_ADMIN access required",
          error: {
            code: "PERMISSION_DENIED",
          },
        });
      }

      const parsed = getAuditLogsSchema.safeParse(request.query);

      if (!parsed.success) {
        return reply.code(400).send({
          success: false,
          message: "Invalid audit log query parameters",
          error: {
            code: "VALIDATION_ERROR",
            details: parsed.error.flatten(),
          },
        });
      }

      try {
        const result = await getAuditLogs(parsed.data);

        return reply.code(200).send({
          success: true,
          message: "Audit logs retrieved successfully",
          data: result,
        });
      } catch (error) {
        if (
          error instanceof Error &&
          (error.message === "Invalid actor ID" ||
            error.message === "Invalid target ID")
        ) {
          return reply.code(400).send({
            success: false,
            message: error.message,
            error: {
              code: "VALIDATION_ERROR",
            },
          });
        }

        throw error;
      }
    },
  );
  app.get(
    "/:auditLogId",
    {
      preHandler: [requireAuth],
    },
    async (request, reply) => {
      const currentUser = request.user;

      if (
        !currentUser ||
        currentUser.role !== UserRole.ADMIN ||
        currentUser.adminRole !== AdminRole.SUPER_ADMIN
      ) {
        return reply.code(403).send({
          success: false,
          message: "SUPER_ADMIN access required",
          error: {
            code: "PERMISSION_DENIED",
          },
        });
      }

      const params = auditLogIdParamsSchema.safeParse(request.params);

      if (!params.success) {
        return reply.code(400).send({
          success: false,
          message: "Invalid audit log ID",
          error: {
            code: "VALIDATION_ERROR",
            details: params.error.flatten(),
          },
        });
      }

      try {
        const auditLog = await getAuditLogById(params.data.auditLogId);

        return reply.code(200).send({
          success: true,
          message: "Audit log retrieved successfully",
          data: auditLog,
        });
      } catch (error) {
        if (error instanceof AuditLogDetailsError) {
          const statusCode = error.code === "AUDIT_LOG_NOT_FOUND" ? 404 : 400;

          return reply.code(statusCode).send({
            success: false,
            message: error.message,
            error: {
              code: error.code,
            },
          });
        }

        throw error;
      }
    },
  );
};

export default auditRoutes;
