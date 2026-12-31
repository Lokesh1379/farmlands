import type { FastifyPluginAsync, FastifyRequest, FastifyReply } from "fastify";

import mongoose from "mongoose";

import { requireAuth } from "../auth/auth.middleware.js";

import {
  createOrder,
  getFarmerOrders,
  getFarmerOrderById,
  acceptFarmerOrder,
  rejectFarmerOrder,
  getBuyerOrders,
  OrderServiceError,
  handleFarmerNegotiation,
  handleBuyerNegotiation,
} from "./order.service.js";
import {
  createOrderSchema,
  rejectOrderSchema,
  OrderStatus,
  farmerNegotiationActionSchema,
  buyerNegotiationActionSchema,
} from "./order.types.js";
import z from "zod";

// --------------------------------------------------
// Error Handler
// --------------------------------------------------

function handleOrderError(
  error: unknown,
  request: FastifyRequest,
  reply: FastifyReply,
) {
  if (error instanceof OrderServiceError) {
    const statusCode =
      error.code === "BUYER_ACCESS_REQUIRED"
        ? 403
        : error.code === "PRODUCT_NOT_FOUND"
          ? 404
          : error.code === "INSUFFICIENT_PRODUCT_STOCK"
            ? 409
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
const farmerOrdersQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    status: z.nativeEnum(OrderStatus).optional(),
  })
  .strict();
// --------------------------------------------------
// Routes
// --------------------------------------------------

const orderRoutes: FastifyPluginAsync = async (app) => {
  // ------------------------------------------------
  // Create Buyer Order
  // ------------------------------------------------

  app.post(
    "/me/orders",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      if (!request.user) {
        return reply.code(401).send({
          success: false,
          message: "Authentication required",
          error: {
            code: "UNAUTHORIZED",
          },
        });
      }

      const parsed = createOrderSchema.safeParse(request.body);

      if (!parsed.success) {
        return reply.code(400).send({
          success: false,
          message: "Invalid order details",
          error: {
            code: "VALIDATION_ERROR",
            details: parsed.error.flatten(),
          },
        });
      }

      try {
        const order = await createOrder(parsed.data, {
          userId: new mongoose.Types.ObjectId(request.user._id),
        });

        return reply.code(201).send({
          success: true,
          message: order.isNegotiable
            ? "Negotiation offer submitted successfully"
            : "Order placed successfully",
          data: {
            order,
          },
        });
      } catch (error) {
        return handleOrderError(error, request, reply);
      }
    },
  );
  // ------------------------------------------------
  // Get Farmer Incoming Orders
  // ------------------------------------------------

  app.get(
    "/me/orders",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      if (!request.user) {
        return reply.code(401).send({
          success: false,
          message: "Authentication required",
          error: { code: "UNAUTHORIZED" },
        });
      }

      const parsed = farmerOrdersQuerySchema.safeParse(request.query);

      if (!parsed.success) {
        return reply.code(400).send({
          success: false,
          message: "Invalid order query parameters",
          error: {
            code: "VALIDATION_ERROR",
            details: parsed.error.flatten(),
          },
        });
      }

      try {
        const context = {
          userId: new mongoose.Types.ObjectId(request.user._id),
        };

        const result =
          request.user.role === "FARMER"
            ? await getFarmerOrders(context, parsed.data)
            : await getBuyerOrders(context, parsed.data);

        return reply.code(200).send({
          success: true,
          message: "Farmer orders retrieved successfully",
          data: result,
        });
      } catch (error) {
        if (error instanceof OrderServiceError) {
          const statusCode =
            error.code === "FARMER_ACCESS_REQUIRED" ? 403 : 400;

          return reply.code(statusCode).send({
            success: false,
            message: error.message,
            error: { code: error.code },
          });
        }

        request.log.error(error);

        return reply.code(500).send({
          success: false,
          message: "Failed to retrieve farmer orders",
          error: { code: "INTERNAL_ERROR" },
        });
      }
    },
  );

  // ------------------------------------------------
  // Get Farmer Order Details
  // ------------------------------------------------

  app.get<{ Params: { orderId: string } }>(
    "/me/orders/:orderId",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      if (!request.user) {
        return reply.code(401).send({
          success: false,
          message: "Authentication required",
          error: { code: "UNAUTHORIZED" },
        });
      }

      const { orderId } = request.params;

      if (!mongoose.isValidObjectId(orderId)) {
        return reply.code(400).send({
          success: false,
          message: "Invalid order ID",
          error: { code: "INVALID_ORDER_ID" },
        });
      }

      try {
        const result = await getFarmerOrderById(
          new mongoose.Types.ObjectId(orderId),
          {
            userId: new mongoose.Types.ObjectId(request.user._id),
          },
        );

        return reply.code(200).send({
          success: true,
          message: "Order details retrieved successfully",
          data: result,
        });
      } catch (error) {
        if (error instanceof OrderServiceError) {
          const statusCode =
            error.code === "FARMER_ACCESS_REQUIRED"
              ? 403
              : error.code === "ORDER_NOT_FOUND"
                ? 404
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
          message: "Failed to retrieve order details",
          error: { code: "INTERNAL_ERROR" },
        });
      }
    },
  );

  // ------------------------------------------------
  // Accept Farmer Order
  // ------------------------------------------------

  app.patch<{ Params: { orderId: string } }>(
    "/me/orders/:orderId/accept",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      if (!request.user) {
        return reply.code(401).send({
          success: false,
          message: "Authentication required",
          error: { code: "UNAUTHORIZED" },
        });
      }

      const { orderId } = request.params;

      if (!mongoose.isValidObjectId(orderId)) {
        return reply.code(400).send({
          success: false,
          message: "Invalid order ID",
          error: { code: "INVALID_ORDER_ID" },
        });
      }

      try {
        const order = await acceptFarmerOrder(
          new mongoose.Types.ObjectId(orderId),
          {
            userId: new mongoose.Types.ObjectId(request.user._id),
          },
        );

        return reply.code(200).send({
          success: true,
          message: "Order accepted successfully",
          data: { order },
        });
      } catch (error) {
        if (error instanceof OrderServiceError) {
          const statusCode =
            error.code === "FARMER_ACCESS_REQUIRED"
              ? 403
              : error.code === "ORDER_NOT_FOUND"
                ? 404
                : error.code === "ORDER_NOT_ACCEPTABLE" ||
                    error.code === "NEGOTIATION_REQUIRED"
                  ? 409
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
          message: "Failed to accept order",
          error: { code: "INTERNAL_ERROR" },
        });
      }
    },
  );

  // ------------------------------------------------
  // Reject Farmer Order
  // ------------------------------------------------

  app.patch<{ Params: { orderId: string } }>(
    "/me/orders/:orderId/reject",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      if (!request.user) {
        return reply.code(401).send({
          success: false,
          message: "Authentication required",
          error: { code: "UNAUTHORIZED" },
        });
      }

      const { orderId } = request.params;

      if (!mongoose.isValidObjectId(orderId)) {
        return reply.code(400).send({
          success: false,
          message: "Invalid order ID",
          error: { code: "INVALID_ORDER_ID" },
        });
      }

      const parsed = rejectOrderSchema.safeParse(request.body);

      if (!parsed.success) {
        return reply.code(400).send({
          success: false,
          message: "Invalid rejection details",
          error: {
            code: "VALIDATION_ERROR",
            details: parsed.error.flatten(),
          },
        });
      }

      try {
        const order = await rejectFarmerOrder(
          new mongoose.Types.ObjectId(orderId),
          parsed.data,
          {
            userId: new mongoose.Types.ObjectId(request.user._id),
          },
        );

        return reply.code(200).send({
          success: true,
          message: "Order rejected successfully",
          data: { order },
        });
      } catch (error) {
        if (error instanceof OrderServiceError) {
          const statusCode =
            error.code === "FARMER_ACCESS_REQUIRED"
              ? 403
              : error.code === "ORDER_NOT_FOUND"
                ? 404
                : [
                      "ORDER_NOT_REJECTABLE",
                      "NEGOTIATION_REQUIRED",
                      "STOCK_RELEASE_FAILED",
                    ].includes(error.code)
                  ? 409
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
          message: "Failed to reject order",
          error: { code: "INTERNAL_ERROR" },
        });
      }
    },
  );

  app.patch(
    "/me/orders/:orderId/negotiate",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      try {
        // 1. Authentication
        if (!request.user) {
          return reply.code(401).send({
            success: false,
            message: "Authentication required.",
            code: "UNAUTHORIZED",
          });
        }

        // 2. Determine user role
        const role = request.user.role;

        if (role !== "FARMER" && role !== "CUSTOMER" && role !== "FACTORY") {
          return reply.code(403).send({
            success: false,
            message: "Your account cannot access negotiation.",
            code: "ROLE_NOT_ALLOWED",
          });
        }

        // 3. Validate order ID
        const params = z
          .object({
            orderId: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid order ID"),
          })
          .safeParse(request.params);

        if (!params.success) {
          return reply.code(400).send({
            success: false,
            message: "Invalid order ID.",
            errors: params.error.flatten(),
          });
        }

        // 4. Validate request body based on role
        const schema =
          role === "FARMER"
            ? farmerNegotiationActionSchema
            : buyerNegotiationActionSchema;

        const body = schema.safeParse(request.body);

        if (!body.success) {
          return reply.code(400).send({
            success: false,
            message: "Invalid negotiation request.",
            errors: body.error.flatten(),
          });
        }

        // 5. Create service context
        const context = {
          userId: new mongoose.Types.ObjectId(request.user._id),
        };

        // 6. Dispatch to appropriate service
        const result =
          role === "FARMER"
            ? await handleFarmerNegotiation(
                params.data.orderId,
                body.data,
                context,
              )
            : await handleBuyerNegotiation(
                params.data.orderId,
                body.data,
                context,
              );

        return reply.code(200).send({
          success: true,
          message: "Negotiation response submitted successfully.",
          data: result,
        });
      } catch (error) {
        if (error instanceof OrderServiceError) {
          const statusCode =
            error.code === "ORDER_NOT_FOUND"
              ? 404
              : error.code === "FARMER_ACCESS_REQUIRED" ||
                  error.code === "BUYER_ACCESS_REQUIRED"
                ? 403
                : error.code === "INSUFFICIENT_STOCK"
                  ? 409
                  : 400;

          return reply.code(statusCode).send({
            success: false,
            message: error.message,
            code: error.code,
          });
        }

        request.log.error(error);

        return reply.code(500).send({
          success: false,
          message: "Failed to process negotiation.",
          code: "INTERNAL_ERROR",
        });
      }
    },
  );
};

export default orderRoutes;
