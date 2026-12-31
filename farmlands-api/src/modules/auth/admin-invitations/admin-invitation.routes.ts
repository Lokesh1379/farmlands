import type { FastifyPluginAsync } from "fastify";

import { requireAuth } from "../auth.middleware.js";
import { requireAdminPermission } from "../authorization.middleware.js";

import { Permission } from "../permissions/permission.types.js";

import { createAdminInvitationSchema } from "./admin-invitation.schema.js";
import { createAdminInvitation } from "./admin-invitation.service.js";
import { env } from "../../../config/env.js";

import { acceptAdminInvitationSchema } from "./admin-invitation-accept.schema.js";

import {
  acceptAdminInvitation,
  AdminInvitationAcceptanceError,
} from "./admin-invitation-accept.service.js";
const adminInvitationRoutes: FastifyPluginAsync = async (app) => {
  app.post(
    "/",
    {
      preHandler: [
        requireAuth,
        requireAdminPermission(Permission.ROLES_MANAGE),
      ],
      config: {
        rateLimit: {
          max: 10,
          timeWindow: "10 minutes",
        },
      },
    },
    async (request, reply) => {
      const validation = createAdminInvitationSchema.safeParse(request.body);

      if (!validation.success) {
        return reply.code(400).send({
          success: false,
          message: "Validation failed",
          error: {
            code: "VALIDATION_ERROR",
            details: validation.error.issues,
          },
        });
      }

      if (!request.user) {
        return reply.code(401).send({
          success: false,
          message: "Authentication required",
          error: {
            code: "AUTH_REQUIRED",
          },
        });
      }

      try {
        const invitation = await createAdminInvitation({
          ...validation.data,
          invitedBy: request.user._id,
        });

        return reply.code(201).send({
          success: true,
          message: "Administrator invitation sent successfully",
          data: {
            invitation,
          },
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : "";

        if (message.includes("Only an active SUPER_ADMIN")) {
          return reply.code(403).send({
            success: false,
            message: "Only an active SUPER_ADMIN can invite administrators",
            error: {
              code: "ADMIN_ACCESS_REQUIRED",
            },
          });
        }

        if (
          message.includes("SUPER_ADMIN cannot be assigned") ||
          message.includes("An account with this email already exists") ||
          message.includes("An active invitation already exists")
        ) {
          return reply.code(409).send({
            success: false,
            message,
            error: {
              code: "INVITATION_CONFLICT",
            },
          });
        }

        if (message.includes("Failed to send administrator invitation email")) {
          request.log.error(error, "Admin invitation email delivery failed");

          return reply.code(500).send({
            success: false,
            message: "Unable to send administrator invitation",
            error: {
              code: "EMAIL_DELIVERY_FAILED",
            },
          });
        }

        request.log.error(error, "Admin invitation creation failed");

        return reply.code(500).send({
          success: false,
          message: "Unable to create administrator invitation",
          error: {
            code: "INTERNAL_ERROR",
          },
        });
      }
    },
  );

  app.post(
    "/accept",
    {
      config: {
        rateLimit: {
          max: 5,
          timeWindow: "10 minutes",
        },
      },
    },
    async (request, reply) => {
      const validation = acceptAdminInvitationSchema.safeParse(request.body);

      if (!validation.success) {
        return reply.code(400).send({
          success: false,
          message: "Validation failed",
          error: {
            code: "VALIDATION_ERROR",
            details: validation.error.issues,
          },
        });
      }

      try {
        const result = await acceptAdminInvitation({
          token: validation.data.token,
          password: validation.data.password,
          userAgent: request.headers["user-agent"],
          ipAddress: request.ip,
        });

        // Set the authenticated session as an HTTP-only cookie.
        reply.setCookie("farmland_session", result.session.token, {
          httpOnly: true,
          secure: env.NODE_ENV === "production",
          sameSite: "lax",
          path: "/",
          expires: result.session.expiresAt,
        });

        // Never expose the session token in the response.
        return reply.code(201).send({
          success: true,
          message: "Administrator account activated successfully",
          data: {
            user: result.user,
            session: {
              id: result.session.sessionId,
              expiresAt: result.session.expiresAt,
            },
          },
        });
      } catch (error) {
        if (error instanceof AdminInvitationAcceptanceError) {
          const statusCode =
            error.code === "INVITATION_ACCOUNT_CONFLICT" ? 409 : 400;

          return reply.code(statusCode).send({
            success: false,
            message: error.message,
            error: {
              code: error.code,
            },
          });
        }

        request.log.error(error, "Admin invitation acceptance failed");
        request.log.error(error, "Admin invitation acceptance failed");
        return reply.code(500).send({
          success: false,
          message: "Unable to accept administrator invitation",
          error: {
            code: "INTERNAL_ERROR",
          },
        });
      }
    },
  );
};

export default adminInvitationRoutes;
