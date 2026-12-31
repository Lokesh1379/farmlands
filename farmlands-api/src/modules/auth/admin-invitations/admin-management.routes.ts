import type { FastifyPluginAsync } from "fastify";

import { UserRole } from "../../users/user.types.js";
import { AdminRole } from "../permissions/permission.types.js";
import { requireAuth } from "../auth.middleware.js";
import { getAdministrators } from "./admin-management.service.js";
import {
  adminUserIdParamsSchema,
  getAdministratorsSchema,
} from "./admin-management.schema.js";
import {
  AdminRoleManagementError,
  updateAdminRole,
} from "./admin-role.service.js";
import { updateAdminRoleSchema } from "./admin-role-update.schema.js";

const adminManagementRoutes: FastifyPluginAsync = async (app) => {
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

      // Continue with query validation...

      const parsed = getAdministratorsSchema.safeParse(request.query);

      if (!parsed.success) {
        return reply.code(400).send({
          success: false,
          message: "Invalid query parameters",
          error: {
            code: "VALIDATION_ERROR",
            details: parsed.error.flatten(),
          },
        });
      }

      const result = await getAdministrators(parsed.data);

      return reply.code(200).send({
        success: true,
        message: "Administrators retrieved successfully",
        data: result,
      });
    },
  );
  app.patch(
    "/:userId/role",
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

      const params = adminUserIdParamsSchema.safeParse(request.params);

      if (!params.success) {
        return reply.code(400).send({
          success: false,
          message: "Invalid administrator ID",
          error: {
            code: "VALIDATION_ERROR",
            details: params.error.flatten(),
          },
        });
      }

      const body = updateAdminRoleSchema.safeParse(request.body);

      if (!body.success) {
        return reply.code(400).send({
          success: false,
          message: "Invalid administrator role",
          error: {
            code: "VALIDATION_ERROR",
            details: body.error.flatten(),
          },
        });
      }

      try {
        const administrator = await updateAdminRole({
          targetUserId: params.data.userId,
          performedBy: currentUser._id.toString(),
          adminRole: body.data.adminRole,
          ipAddress: request.ip,
          userAgent: request.headers["user-agent"],
        });
        return reply.code(200).send({
          success: true,
          message: "Administrator role updated successfully",
          data: administrator,
        });
      } catch (error) {
        if (error instanceof AdminRoleManagementError) {
          const statusCode =
            error.code === "ADMIN_NOT_FOUND"
              ? 404
              : error.code === "SUPER_ADMIN_PROTECTED" ||
                  error.code === "SELF_ROLE_MODIFICATION_NOT_ALLOWED"
                ? 403
                : 400;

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

export default adminManagementRoutes;
