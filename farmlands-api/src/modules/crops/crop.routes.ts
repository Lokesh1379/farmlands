import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from "fastify";
import mongoose from "mongoose";
import { z } from "zod";

import { requireAuth } from "../auth/auth.middleware.js";

import {
  createCrop,
  getMyCrops,
  getCropById,
  updateCrop,
  updateCropStatus,
  CropServiceError,
} from "./crop.service.js";

import {
  createCropSchema,
  updateCropSchema,
  CropStatus,
} from "./crop.types.js";

const updateCropStatusSchema = z
  .object({
    status: z.nativeEnum(CropStatus),
  })
  .strict();

const farmQuerySchema = z
  .object({
    farmId: z
      .string()
      .regex(/^[a-f\d]{24}$/i, "Invalid farm ID")
      .optional(),
  })
  .strict();

function getContext(request: FastifyRequest) {
  return {
    userId: new mongoose.Types.ObjectId(request.user!._id),
    role: request.user!.role,
  };
}

function getCropServiceError(
  error: unknown,
  request: FastifyRequest,
  reply: FastifyReply,
) {
  if (error instanceof CropServiceError) {
    const notFoundCodes = [
      "USER_NOT_FOUND",
      "FARM_NOT_FOUND",
      "CROP_NOT_FOUND",
    ];

    const forbiddenCodes = ["ACCOUNT_NOT_ACTIVE", "FARMER_ACCESS_REQUIRED"];

    const statusCode = notFoundCodes.includes(error.code)
      ? 404
      : forbiddenCodes.includes(error.code)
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

const cropRoutes: FastifyPluginAsync = async (app) => {
  // Create crop
  app.post(
    "/me/crops",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      if (!request.user) {
        return reply.code(401).send({
          success: false,
          message: "Authentication required",
          error: { code: "UNAUTHORIZED" },
        });
      }

      const parsed = createCropSchema.safeParse(request.body);

      if (!parsed.success) {
        return reply.code(400).send({
          success: false,
          message: "Invalid crop details",
          error: {
            code: "VALIDATION_ERROR",
            details: parsed.error.flatten(),
          },
        });
      }

      try {
        const crop = await createCrop(parsed.data, getContext(request));

        return reply.code(201).send({
          success: true,
          message: "Crop created successfully",
          data: { crop },
        });
      } catch (error) {
        return getCropServiceError(error, request, reply);
      }
    },
  );

  // Get all crops, optionally filtered by farm
  app.get(
    "/me/crops",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      if (!request.user) {
        return reply.code(401).send({
          success: false,
          message: "Authentication required",
          error: { code: "UNAUTHORIZED" },
        });
      }

      const parsed = farmQuerySchema.safeParse(request.query);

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

      try {
        const farmId = parsed.data.farmId
          ? new mongoose.Types.ObjectId(parsed.data.farmId)
          : undefined;

        const crops = await getMyCrops(getContext(request), farmId);

        return reply.code(200).send({
          success: true,
          message: "Crops retrieved successfully",
          data: {
            crops,
            count: crops.length,
          },
        });
      } catch (error) {
        return getCropServiceError(error, request, reply);
      }
    },
  );

  // Get one crop
  app.get<{ Params: { cropId: string } }>(
    "/me/crops/:cropId",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      if (!request.user) {
        return reply.code(401).send({
          success: false,
          message: "Authentication required",
          error: { code: "UNAUTHORIZED" },
        });
      }

      const { cropId } = request.params;

      if (!mongoose.isValidObjectId(cropId)) {
        return reply.code(400).send({
          success: false,
          message: "Invalid crop ID",
          error: { code: "INVALID_CROP_ID" },
        });
      }

      try {
        const crop = await getCropById(
          new mongoose.Types.ObjectId(cropId),
          getContext(request),
        );

        return reply.code(200).send({
          success: true,
          message: "Crop retrieved successfully",
          data: { crop },
        });
      } catch (error) {
        return getCropServiceError(error, request, reply);
      }
    },
  );

  // Update crop details
  app.patch<{ Params: { cropId: string } }>(
    "/me/crops/:cropId",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      if (!request.user) {
        return reply.code(401).send({
          success: false,
          message: "Authentication required",
          error: { code: "UNAUTHORIZED" },
        });
      }

      const { cropId } = request.params;

      if (!mongoose.isValidObjectId(cropId)) {
        return reply.code(400).send({
          success: false,
          message: "Invalid crop ID",
          error: { code: "INVALID_CROP_ID" },
        });
      }

      const parsed = updateCropSchema.safeParse(request.body);

      if (!parsed.success) {
        return reply.code(400).send({
          success: false,
          message: "Invalid crop details",
          error: {
            code: "VALIDATION_ERROR",
            details: parsed.error.flatten(),
          },
        });
      }

      try {
        const crop = await updateCrop(
          new mongoose.Types.ObjectId(cropId),
          parsed.data,
          getContext(request),
        );

        return reply.code(200).send({
          success: true,
          message: "Crop updated successfully",
          data: { crop },
        });
      } catch (error) {
        return getCropServiceError(error, request, reply);
      }
    },
  );

  // Update crop lifecycle status
  app.patch<{ Params: { cropId: string } }>(
    "/me/crops/:cropId/status",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      if (!request.user) {
        return reply.code(401).send({
          success: false,
          message: "Authentication required",
          error: { code: "UNAUTHORIZED" },
        });
      }

      const { cropId } = request.params;

      if (!mongoose.isValidObjectId(cropId)) {
        return reply.code(400).send({
          success: false,
          message: "Invalid crop ID",
          error: { code: "INVALID_CROP_ID" },
        });
      }

      const parsed = updateCropStatusSchema.safeParse(request.body);

      if (!parsed.success) {
        return reply.code(400).send({
          success: false,
          message: "Invalid crop status",
          error: {
            code: "VALIDATION_ERROR",
            details: parsed.error.flatten(),
          },
        });
      }

      try {
        const crop = await updateCropStatus(
          new mongoose.Types.ObjectId(cropId),
          parsed.data.status,
          getContext(request),
        );

        return reply.code(200).send({
          success: true,
          message: "Crop status updated successfully",
          data: { crop },
        });
      } catch (error) {
        return getCropServiceError(error, request, reply);
      }
    },
  );
};

export default cropRoutes;
