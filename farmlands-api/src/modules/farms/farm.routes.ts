import type { FastifyPluginAsync } from "fastify";
import mongoose from "mongoose";

import { requireAuth } from "../auth/auth.middleware.js";

import {
  createFarm,
  getMyFarms,
  getFarmById,
  updateFarm,
  deactivateFarm,
  FarmServiceError,
} from "./farm.service.js";

import { createFarmSchema, updateFarmSchema } from "./farm.types.js";

const farmRoutes: FastifyPluginAsync = async (app) => {
  function getContext(request: typeof app extends never ? never : any) {
    return {
      userId: new mongoose.Types.ObjectId(request.user._id),
      role: request.user.role,
    };
  }

  function getServiceError(error: unknown, request: any, reply: any) {
    if (error instanceof FarmServiceError) {
      const statusCode =
        error.code === "USER_NOT_FOUND" || error.code === "FARM_NOT_FOUND"
          ? 404
          : error.code === "ACCOUNT_NOT_ACTIVE" ||
              error.code === "FARMER_ACCESS_REQUIRED"
            ? 403
            : 400;

      return reply.code(statusCode).send({
        success: false,
        message: error.message,
        error: { code: error.code },
      });
    }

    request.log.error(error);

    return reply.code(500).send({
      success: false,
      message: "An unexpected error occurred",
      error: { code: "INTERNAL_ERROR" },
    });
  }

  // Create farm
  app.post(
    "/me/farms",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      if (!request.user) {
        return reply.code(401).send({
          success: false,
          message: "Authentication required",
          error: { code: "UNAUTHORIZED" },
        });
      }

      const parsed = createFarmSchema.safeParse(request.body);

      if (!parsed.success) {
        return reply.code(400).send({
          success: false,
          message: "Invalid farm details",
          error: {
            code: "VALIDATION_ERROR",
            details: parsed.error.flatten(),
          },
        });
      }

      try {
        const farm = await createFarm(parsed.data, getContext(request));

        return reply.code(201).send({
          success: true,
          message: "Farm created successfully",
          data: { farm },
        });
      } catch (error) {
        return getServiceError(error, request, reply);
      }
    },
  );

  // Get all my farms
  app.get(
    "/me/farms",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      if (!request.user) {
        return reply.code(401).send({
          success: false,
          message: "Authentication required",
          error: { code: "UNAUTHORIZED" },
        });
      }

      try {
        const farms = await getMyFarms(getContext(request));

        return reply.code(200).send({
          success: true,
          message: "Farms retrieved successfully",
          data: { farms, count: farms.length },
        });
      } catch (error) {
        return getServiceError(error, request, reply);
      }
    },
  );

  // Get one farm
  app.get(
    "/me/farms/:farmId",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      if (!request.user) {
        return reply.code(401).send({
          success: false,
          message: "Authentication required",
          error: { code: "UNAUTHORIZED" },
        });
      }

      const { farmId } = request.params as { farmId: string };

      if (!mongoose.isValidObjectId(farmId)) {
        return reply.code(400).send({
          success: false,
          message: "Invalid farm ID",
          error: { code: "INVALID_FARM_ID" },
        });
      }

      try {
        const farm = await getFarmById(
          new mongoose.Types.ObjectId(farmId),
          getContext(request),
        );

        return reply.code(200).send({
          success: true,
          message: "Farm retrieved successfully",
          data: { farm },
        });
      } catch (error) {
        return getServiceError(error, request, reply);
      }
    },
  );

  // Update farm
  app.patch(
    "/me/farms/:farmId",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      if (!request.user) {
        return reply.code(401).send({
          success: false,
          message: "Authentication required",
          error: { code: "UNAUTHORIZED" },
        });
      }

      const { farmId } = request.params as { farmId: string };

      if (!mongoose.isValidObjectId(farmId)) {
        return reply.code(400).send({
          success: false,
          message: "Invalid farm ID",
          error: { code: "INVALID_FARM_ID" },
        });
      }

      const parsed = updateFarmSchema.safeParse(request.body);

      if (!parsed.success) {
        return reply.code(400).send({
          success: false,
          message: "Invalid farm details",
          error: {
            code: "VALIDATION_ERROR",
            details: parsed.error.flatten(),
          },
        });
      }

      try {
        const farm = await updateFarm(
          new mongoose.Types.ObjectId(farmId),
          parsed.data,
          getContext(request),
        );

        return reply.code(200).send({
          success: true,
          message: "Farm updated successfully",
          data: { farm },
        });
      } catch (error) {
        return getServiceError(error, request, reply);
      }
    },
  );

  // Deactivate farm
  app.patch(
    "/me/farms/:farmId/deactivate",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      if (!request.user) {
        return reply.code(401).send({
          success: false,
          message: "Authentication required",
          error: { code: "UNAUTHORIZED" },
        });
      }

      const { farmId } = request.params as { farmId: string };

      if (!mongoose.isValidObjectId(farmId)) {
        return reply.code(400).send({
          success: false,
          message: "Invalid farm ID",
          error: { code: "INVALID_FARM_ID" },
        });
      }

      try {
        const farm = await deactivateFarm(
          new mongoose.Types.ObjectId(farmId),
          getContext(request),
        );

        return reply.code(200).send({
          success: true,
          message: "Farm deactivated successfully",
          data: { farm },
        });
      } catch (error) {
        return getServiceError(error, request, reply);
      }
    },
  );
};

export default farmRoutes;
