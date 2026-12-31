import type { FastifyPluginAsync } from "fastify";
import mongoose from "mongoose";

import { requireAuth } from "../auth/auth.middleware.js";

import {
  getUserProfile,
  updateUserProfile,
  updateUserProfileLocation,
  deleteUserProfileLocation,
  UserProfileServiceError,
} from "./user-profile.service.js";

import {
  updateUserProfileSchema,
  updateUserProfileLocationSchema,
} from "./schemas/update-user-profile.schema.js";

const userProfileRoutes: FastifyPluginAsync = async (app) => {
  /**
   * GET /me/profile
   * Retrieve authenticated user's profile.
   */
  app.get(
    "/me/profile",
    {
      preHandler: [requireAuth],
    },
    async (request, reply) => {
      if (!request.user) {
        return reply.status(401).send({
          success: false,
          message: "Authentication required",
        });
      }

      try {
        const userId = new mongoose.Types.ObjectId(request.user._id);

        const profile = await getUserProfile(userId);

        return reply.status(200).send({
          success: true,
          message: "User profile retrieved successfully",
          data: {
            profile,
          },
        });
      } catch (error) {
        if (error instanceof UserProfileServiceError) {
          return reply.status(404).send({
            success: false,
            message: error.message,
            code: error.code,
          });
        }

        request.log.error(error, "Failed to retrieve user profile");

        return reply.status(500).send({
          success: false,
          message: "Failed to retrieve user profile",
        });
      }
    },
  );

  /**
   * PATCH /me/profile
   * Update authenticated user's profile.
   */
  app.patch(
    "/me/profile",
    {
      preHandler: [requireAuth],
    },
    async (request, reply) => {
      if (!request.user) {
        return reply.status(401).send({
          success: false,
          message: "Authentication required",
        });
      }

      const parsed = updateUserProfileSchema.safeParse(request.body);

      if (!parsed.success) {
        return reply.status(400).send({
          success: false,
          message: "Invalid profile data",
          errors: parsed.error.flatten(),
        });
      }

      try {
        const context = {
          userId: new mongoose.Types.ObjectId(request.user._id),
          role: request.user.role,
          ipAddress: request.ip,
          userAgent: request.headers["user-agent"],
        };

        const profile = await updateUserProfile(parsed.data, context);

        return reply.status(200).send({
          success: true,
          message: "User profile updated successfully",
          data: {
            profile,
          },
        });
      } catch (error) {
        if (error instanceof UserProfileServiceError) {
          const statusCode =
            error.code === "USER_NOT_FOUND" ||
            error.code === "PROFILE_NOT_FOUND"
              ? 404
              : 400;

          return reply.status(statusCode).send({
            success: false,
            message: error.message,
            code: error.code,
          });
        }

        request.log.error(error, "Failed to update user profile");

        return reply.status(500).send({
          success: false,
          message: "Failed to update user profile",
        });
      }
    },
  );

  /**
   * PATCH /me/profile/location
   * Update authenticated user's geographic location.
   */
  app.patch(
    "/me/profile/location",
    {
      preHandler: [requireAuth],
    },
    async (request, reply) => {
      if (!request.user) {
        return reply.status(401).send({
          success: false,
          message: "Authentication required",
        });
      }

      const parsed = updateUserProfileLocationSchema.safeParse(request.body);

      if (!parsed.success) {
        return reply.status(400).send({
          success: false,
          message: "Invalid location data",
          errors: parsed.error.flatten(),
        });
      }

      try {
        const context = {
          userId: new mongoose.Types.ObjectId(request.user._id),
          role: request.user.role,
          ipAddress: request.ip,
          userAgent: request.headers["user-agent"],
        };

        const result = await updateUserProfileLocation(parsed.data, context);

        return reply.status(200).send({
          success: true,
          message: "Profile location updated successfully",
          data: result,
        });
      } catch (error) {
        if (error instanceof UserProfileServiceError) {
          return reply.status(404).send({
            success: false,
            message: error.message,
            code: error.code,
          });
        }

        request.log.error(error, "Failed to update profile location");

        return reply.status(500).send({
          success: false,
          message: "Failed to update profile location",
        });
      }
    },
  );

  /**
   * DELETE /me/profile/location
   * Remove authenticated user's saved geographic location.
   */
  app.delete(
    "/me/profile/location",
    {
      preHandler: [requireAuth],
    },
    async (request, reply) => {
      if (!request.user) {
        return reply.status(401).send({
          success: false,
          message: "Authentication required",
        });
      }

      try {
        const context = {
          userId: new mongoose.Types.ObjectId(request.user._id),
          role: request.user.role,
          ipAddress: request.ip,
          userAgent: request.headers["user-agent"],
        };

        const result = await deleteUserProfileLocation(context);

        return reply.status(200).send({
          success: true,
          message: "Profile location deleted successfully",
          data: result,
        });
      } catch (error) {
        if (error instanceof UserProfileServiceError) {
          return reply.status(404).send({
            success: false,
            message: error.message,
            code: error.code,
          });
        }

        request.log.error(error, "Failed to delete profile location");

        return reply.status(500).send({
          success: false,
          message: "Failed to delete profile location",
        });
      }
    },
  );
};

export default userProfileRoutes;
