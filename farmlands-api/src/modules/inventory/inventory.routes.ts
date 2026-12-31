import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from "fastify";

import mongoose from "mongoose";
import { z } from "zod";

import { requireAuth } from "../auth/auth.middleware.js";
import {
  getLowStockInventory,
  getInventoryDashboardSummary,
} from "./inventory.service.js";
import {
  createInventory,
  getMyInventory,
  getInventoryById,
  updateInventory,
  recordStockMovement,
  getInventoryTransactions,
  archiveInventory,
  stockMovementSchema,
  InventoryServiceError,
} from "./inventory.service.js";

import {
  createInventorySchema,
  updateInventorySchema,
} from "./inventory.types.js";

// --------------------------------------------------
// Validation
// --------------------------------------------------

const inventoryIdParamsSchema = z
  .object({
    inventoryId: z.string().regex(/^[a-f\d]{24}$/i, "Invalid inventory ID"),
  })
  .strict();

const inventoryQuerySchema = z
  .object({
    farmId: z
      .string()
      .regex(/^[a-f\d]{24}$/i, "Invalid farm ID")
      .optional(),
  })
  .strict();

// --------------------------------------------------
// Helpers
// --------------------------------------------------

function getContext(request: FastifyRequest) {
  return {
    userId: new mongoose.Types.ObjectId(request.user!._id),
    role: request.user!.role,
  };
}

function handleInventoryError(
  error: unknown,
  request: FastifyRequest,
  reply: FastifyReply,
) {
  if (error instanceof InventoryServiceError) {
    const notFoundCodes = [
      "USER_NOT_FOUND",
      "FARM_NOT_FOUND",
      "CROP_NOT_FOUND",
      "INVENTORY_NOT_FOUND",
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
      error: {
        code: error.code,
      },
    });
  }

  request.log.error(error);

  return reply.code(500).send({
    success: false,
    message: "An unexpected error occurred",
    error: {
      code: "INTERNAL_ERROR",
    },
  });
}

// --------------------------------------------------
// Routes
// --------------------------------------------------

const inventoryRoutes: FastifyPluginAsync = async (app) => {
  // Create inventory item
  app.post(
    "/me/inventory",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      if (!request.user) {
        return reply.code(401).send({
          success: false,
          message: "Authentication required",
          error: { code: "UNAUTHORIZED" },
        });
      }

      const parsed = createInventorySchema.safeParse(request.body);

      if (!parsed.success) {
        return reply.code(400).send({
          success: false,
          message: "Invalid inventory details",
          error: {
            code: "VALIDATION_ERROR",
            details: parsed.error.flatten(),
          },
        });
      }

      try {
        const inventory = await createInventory(
          parsed.data,
          getContext(request),
        );

        return reply.code(201).send({
          success: true,
          message: "Inventory created successfully",
          data: { inventory },
        });
      } catch (error) {
        return handleInventoryError(error, request, reply);
      }
    },
  );

  // Get all inventory items, optionally filtered by farm
  app.get(
    "/me/inventory",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      if (!request.user) {
        return reply.code(401).send({
          success: false,
          message: "Authentication required",
          error: { code: "UNAUTHORIZED" },
        });
      }

      const parsed = inventoryQuerySchema.safeParse(request.query);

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

        const inventory = await getMyInventory(getContext(request), farmId);

        return reply.code(200).send({
          success: true,
          message: "Inventory retrieved successfully",
          data: {
            inventory,
            count: inventory.length,
          },
        });
      } catch (error) {
        return handleInventoryError(error, request, reply);
      }
    },
  );

  // Get one inventory item
  app.get<{ Params: { inventoryId: string } }>(
    "/me/inventory/:inventoryId",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      if (!request.user) {
        return reply.code(401).send({
          success: false,
          message: "Authentication required",
          error: { code: "UNAUTHORIZED" },
        });
      }

      const parsed = inventoryIdParamsSchema.safeParse(request.params);

      if (!parsed.success) {
        return reply.code(400).send({
          success: false,
          message: "Invalid inventory ID",
          error: {
            code: "INVALID_INVENTORY_ID",
          },
        });
      }

      try {
        const inventory = await getInventoryById(
          new mongoose.Types.ObjectId(parsed.data.inventoryId),
          getContext(request),
        );

        return reply.code(200).send({
          success: true,
          message: "Inventory retrieved successfully",
          data: { inventory },
        });
      } catch (error) {
        return handleInventoryError(error, request, reply);
      }
    },
  );

  // Update inventory details (not stock quantity)
  app.patch<{ Params: { inventoryId: string } }>(
    "/me/inventory/:inventoryId",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      if (!request.user) {
        return reply.code(401).send({
          success: false,
          message: "Authentication required",
          error: { code: "UNAUTHORIZED" },
        });
      }

      const params = inventoryIdParamsSchema.safeParse(request.params);

      if (!params.success) {
        return reply.code(400).send({
          success: false,
          message: "Invalid inventory ID",
          error: { code: "INVALID_INVENTORY_ID" },
        });
      }

      const parsed = updateInventorySchema.safeParse(request.body);

      if (!parsed.success) {
        return reply.code(400).send({
          success: false,
          message: "Invalid inventory details",
          error: {
            code: "VALIDATION_ERROR",
            details: parsed.error.flatten(),
          },
        });
      }

      try {
        const inventory = await updateInventory(
          new mongoose.Types.ObjectId(params.data.inventoryId),
          parsed.data,
          getContext(request),
        );

        return reply.code(200).send({
          success: true,
          message: "Inventory updated successfully",
          data: { inventory },
        });
      } catch (error) {
        return handleInventoryError(error, request, reply);
      }
    },
  );

  // Record stock movement
  app.post<{ Params: { inventoryId: string } }>(
    "/me/inventory/:inventoryId/movements",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      if (!request.user) {
        return reply.code(401).send({
          success: false,
          message: "Authentication required",
          error: { code: "UNAUTHORIZED" },
        });
      }

      const params = inventoryIdParamsSchema.safeParse(request.params);

      if (!params.success) {
        return reply.code(400).send({
          success: false,
          message: "Invalid inventory ID",
          error: { code: "INVALID_INVENTORY_ID" },
        });
      }

      const parsed = stockMovementSchema.safeParse(request.body);

      if (!parsed.success) {
        return reply.code(400).send({
          success: false,
          message: "Invalid stock movement",
          error: {
            code: "VALIDATION_ERROR",
            details: parsed.error.flatten(),
          },
        });
      }

      try {
        const result = await recordStockMovement(
          new mongoose.Types.ObjectId(params.data.inventoryId),
          parsed.data,
          getContext(request),
        );

        return reply.code(201).send({
          success: true,
          message: "Stock movement recorded successfully",
          data: result,
        });
      } catch (error) {
        return handleInventoryError(error, request, reply);
      }
    },
  );

  // Get inventory transaction history
  app.get<{ Params: { inventoryId: string } }>(
    "/me/inventory/:inventoryId/transactions",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      if (!request.user) {
        return reply.code(401).send({
          success: false,
          message: "Authentication required",
          error: { code: "UNAUTHORIZED" },
        });
      }

      const parsed = inventoryIdParamsSchema.safeParse(request.params);

      if (!parsed.success) {
        return reply.code(400).send({
          success: false,
          message: "Invalid inventory ID",
          error: { code: "INVALID_INVENTORY_ID" },
        });
      }

      try {
        const transactions = await getInventoryTransactions(
          new mongoose.Types.ObjectId(parsed.data.inventoryId),
          getContext(request),
        );

        return reply.code(200).send({
          success: true,
          message: "Inventory transactions retrieved successfully",
          data: {
            transactions,
            count: transactions.length,
          },
        });
      } catch (error) {
        return handleInventoryError(error, request, reply);
      }
    },
  );

  // Archive inventory item
  app.patch<{ Params: { inventoryId: string } }>(
    "/me/inventory/:inventoryId/archive",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      if (!request.user) {
        return reply.code(401).send({
          success: false,
          message: "Authentication required",
          error: { code: "UNAUTHORIZED" },
        });
      }

      const parsed = inventoryIdParamsSchema.safeParse(request.params);

      if (!parsed.success) {
        return reply.code(400).send({
          success: false,
          message: "Invalid inventory ID",
          error: { code: "INVALID_INVENTORY_ID" },
        });
      }

      try {
        const inventory = await archiveInventory(
          new mongoose.Types.ObjectId(parsed.data.inventoryId),
          getContext(request),
        );

        return reply.code(200).send({
          success: true,
          message: "Inventory archived successfully",
          data: { inventory },
        });
      } catch (error) {
        return handleInventoryError(error, request, reply);
      }
    },
  );
  // Get low-stock inventory alerts
  app.get(
    "/me/inventory/alerts/low-stock",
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
        const items = await getLowStockInventory(getContext(request));

        return reply.code(200).send({
          success: true,
          message: "Low-stock inventory retrieved successfully",
          data: {
            items,
            count: items.length,
          },
        });
      } catch (error) {
        return handleInventoryError(error, request, reply);
      }
    },
  );

  // Get inventory dashboard summary
  app.get(
    "/me/inventory/dashboard-summary",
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
        const summary = await getInventoryDashboardSummary(getContext(request));

        return reply.code(200).send({
          success: true,
          message: "Inventory dashboard retrieved successfully",
          data: { summary },
        });
      } catch (error) {
        return handleInventoryError(error, request, reply);
      }
    },
  );
};

export default inventoryRoutes;
