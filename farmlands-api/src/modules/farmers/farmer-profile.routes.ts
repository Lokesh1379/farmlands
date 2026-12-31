import type { FastifyPluginAsync } from "fastify";
import mongoose from "mongoose";

import { requireAuth } from "../auth/auth.middleware.js";

import {
  getFarmerProfile,
  updateFarmerProfile,
  FarmerProfileServiceError,
} from "./farmer-profile.service.js";

import { updateFarmerProfileSchema } from "./farmer-profile.types.js";

const farmerProfileRoutes: FastifyPluginAsync = async (app) => {
  /**
   * GET /me/farmer-profile
   * Retrieve or create authenticated farmer's profile.
   */
  app.get(
    "/me/farmer-profile",
    {
      preHandler: [requireAuth],
    },
    async (request, reply) => {
      if (!request.user) {
        return reply.code(401).send({
          success: false,
          message: "Authentication required",
        });
      }

      try {
        const userId = new mongoose.Types.ObjectId(request.user._id);

        const profile = await getFarmerProfile(userId);

        return reply.code(200).send({
          success: true,
          message: "Farmer profile retrieved successfully",
          data: { profile },
        });
      } catch (error) {
        if (error instanceof FarmerProfileServiceError) {
          const statusCode =
            error.code === "USER_NOT_FOUND"
              ? 404
              : error.code === "ACCOUNT_NOT_ACTIVE"
                ? 403
                : error.code === "FARMER_ACCESS_REQUIRED"
                  ? 403
                  : 400;

          return reply.code(statusCode).send({
            success: false,
            message: error.message,
            error: { code: error.code },
          });
        }

        request.log.error(error, "Failed to retrieve farmer profile");

        return reply.code(500).send({
          success: false,
          message: "Failed to retrieve farmer profile",
          error: { code: "INTERNAL_ERROR" },
        });
      }
    },
  );

  /**
   * PATCH /me/farmer-profile
   * Update authenticated farmer's profile.
   */
  app.patch(
    "/me/farmer-profile",
    {
      preHandler: [requireAuth],
    },
    async (request, reply) => {
      if (!request.user) {
        return reply.code(401).send({
          success: false,
          message: "Authentication required",
        });
      }

      const parsed = updateFarmerProfileSchema.safeParse(request.body);

      if (!parsed.success) {
        return reply.code(400).send({
          success: false,
          message: "Invalid farmer profile data",
          error: {
            code: "VALIDATION_ERROR",
            details: parsed.error.flatten(),
          },
        });
      }

      try {
        const context = {
          userId: new mongoose.Types.ObjectId(request.user._id),
          role: request.user.role,
          ipAddress: request.ip,
          userAgent: request.headers["user-agent"],
        };

        const profile = await updateFarmerProfile(parsed.data, context);

        return reply.code(200).send({
          success: true,
          message: "Farmer profile updated successfully",
          data: { profile },
        });
      } catch (error) {
        if (error instanceof FarmerProfileServiceError) {
          const statusCode =
            error.code === "USER_NOT_FOUND"
              ? 404
              : error.code === "ACCOUNT_NOT_ACTIVE"
                ? 403
                : error.code === "FARMER_ACCESS_REQUIRED"
                  ? 403
                  : error.code === "PROFILE_NOT_FOUND"
                    ? 404
                    : 400;

          return reply.code(statusCode).send({
            success: false,
            message: error.message,
            error: { code: error.code },
          });
        }

        request.log.error(error, "Failed to update farmer profile");

        return reply.code(500).send({
          success: false,
          message: "Failed to update farmer profile",
          error: { code: "INTERNAL_ERROR" },
        });
      }
    },
  );
};

export default farmerProfileRoutes;
