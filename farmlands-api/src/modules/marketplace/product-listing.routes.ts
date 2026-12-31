import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from "fastify";

import mongoose from "mongoose";
import { z } from "zod";

import { requireAuth } from "../auth/auth.middleware.js";

import {
  createProductListing,
  getMyProductListings,
  getMyProductListingById,
  updateProductListing,
  activateProductListing,
  pauseProductListing,
  archiveProductListing,
  ProductListingServiceError,
} from "./product-listing.service.js";

import {
  createProductListingSchema,
  updateProductListingSchema,
  ProductListingStatus,
} from "./product-listing.types.js";
import productDetailsRoutes from "./product-details.routes.js";
// --------------------------------------------------
// Validation
// --------------------------------------------------

const listingIdParamsSchema = z
  .object({
    listingId: z.string().regex(/^[a-f\d]{24}$/i, "Invalid listing ID"),
  })
  .strict();

const listingQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),

    limit: z.coerce.number().int().min(1).max(100).default(20),

    status: z.nativeEnum(ProductListingStatus).optional(),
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

function handleProductListingError(
  error: unknown,
  request: FastifyRequest,
  reply: FastifyReply,
) {
  if (error instanceof ProductListingServiceError) {
    const notFoundCodes = [
      "USER_NOT_FOUND",
      "FARM_NOT_FOUND",
      "PRODUCE_INVENTORY_NOT_FOUND",
      "LISTING_NOT_FOUND",
    ];

    const forbiddenCodes = ["ACCOUNT_NOT_ACTIVE", "FARMER_ACCESS_REQUIRED"];

    const conflictCodes = [
      "LISTING_HAS_RESERVATIONS",
      "LISTING_ALREADY_ARCHIVED",
      "INSUFFICIENT_UNRESERVED_STOCK",
      "INSUFFICIENT_INVENTORY",
      "RESERVATION_RELEASE_FAILED",
    ];

    const statusCode = notFoundCodes.includes(error.code)
      ? 404
      : forbiddenCodes.includes(error.code)
        ? 403
        : conflictCodes.includes(error.code)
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

// --------------------------------------------------
// Routes
// --------------------------------------------------

const productListingRoutes: FastifyPluginAsync = async (app) => {
  // ------------------------------------------------
  // Create product listing
  // ------------------------------------------------
  await app.register(productDetailsRoutes);
  app.post(
    "/me/product-listings",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      if (!request.user) {
        return reply.code(401).send({
          success: false,
          message: "Authentication required",
          error: { code: "UNAUTHORIZED" },
        });
      }

      const parsed = createProductListingSchema.safeParse(request.body);

      if (!parsed.success) {
        return reply.code(400).send({
          success: false,
          message: "Invalid product listing details",
          error: {
            code: "VALIDATION_ERROR",
            details: parsed.error.flatten(),
          },
        });
      }

      try {
        const listing = await createProductListing(
          parsed.data,
          getContext(request),
        );

        return reply.code(201).send({
          success: true,
          message: "Product listing created successfully",
          data: { listing },
        });
      } catch (error) {
        return handleProductListingError(error, request, reply);
      }
    },
  );

  // ------------------------------------------------
  // Get farmer's product listings
  // ------------------------------------------------

  app.get(
    "/me/product-listings",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      if (!request.user) {
        return reply.code(401).send({
          success: false,
          message: "Authentication required",
          error: { code: "UNAUTHORIZED" },
        });
      }

      const parsed = listingQuerySchema.safeParse(request.query);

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
        const result = await getMyProductListings(
          getContext(request),
          parsed.data,
        );

        return reply.code(200).send({
          success: true,
          message: "Product listings retrieved successfully",
          data: result,
        });
      } catch (error) {
        return handleProductListingError(error, request, reply);
      }
    },
  );

  // ------------------------------------------------
  // Get one product listing
  // ------------------------------------------------

  app.get<{ Params: { listingId: string } }>(
    "/me/product-listings/:listingId",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      if (!request.user) {
        return reply.code(401).send({
          success: false,
          message: "Authentication required",
          error: { code: "UNAUTHORIZED" },
        });
      }

      const parsed = listingIdParamsSchema.safeParse(request.params);

      if (!parsed.success) {
        return reply.code(400).send({
          success: false,
          message: "Invalid listing ID",
          error: { code: "INVALID_LISTING_ID" },
        });
      }

      try {
        const listing = await getMyProductListingById(
          new mongoose.Types.ObjectId(parsed.data.listingId),
          getContext(request),
        );

        return reply.code(200).send({
          success: true,
          message: "Product listing retrieved successfully",
          data: { listing },
        });
      } catch (error) {
        return handleProductListingError(error, request, reply);
      }
    },
  );

  // ------------------------------------------------
  // Update product listing
  // ------------------------------------------------

  app.patch<{ Params: { listingId: string } }>(
    "/me/product-listings/:listingId",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      if (!request.user) {
        return reply.code(401).send({
          success: false,
          message: "Authentication required",
          error: { code: "UNAUTHORIZED" },
        });
      }

      const params = listingIdParamsSchema.safeParse(request.params);

      if (!params.success) {
        return reply.code(400).send({
          success: false,
          message: "Invalid listing ID",
          error: { code: "INVALID_LISTING_ID" },
        });
      }

      const parsed = updateProductListingSchema.safeParse(request.body);

      if (!parsed.success) {
        return reply.code(400).send({
          success: false,
          message: "Invalid product listing details",
          error: {
            code: "VALIDATION_ERROR",
            details: parsed.error.flatten(),
          },
        });
      }

      try {
        const listing = await updateProductListing(
          new mongoose.Types.ObjectId(params.data.listingId),
          parsed.data,
          getContext(request),
        );

        return reply.code(200).send({
          success: true,
          message: "Product listing updated successfully",
          data: { listing },
        });
      } catch (error) {
        return handleProductListingError(error, request, reply);
      }
    },
  );

  // ------------------------------------------------
  // Activate product listing
  // ------------------------------------------------

  app.patch<{ Params: { listingId: string } }>(
    "/me/product-listings/:listingId/activate",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      if (!request.user) {
        return reply.code(401).send({
          success: false,
          message: "Authentication required",
          error: { code: "UNAUTHORIZED" },
        });
      }

      const parsed = listingIdParamsSchema.safeParse(request.params);

      if (!parsed.success) {
        return reply.code(400).send({
          success: false,
          message: "Invalid listing ID",
          error: { code: "INVALID_LISTING_ID" },
        });
      }

      try {
        const listing = await activateProductListing(
          new mongoose.Types.ObjectId(parsed.data.listingId),
          getContext(request),
        );

        return reply.code(200).send({
          success: true,
          message: "Product listing activated successfully",
          data: { listing },
        });
      } catch (error) {
        return handleProductListingError(error, request, reply);
      }
    },
  );

  // ------------------------------------------------
  // Pause product listing
  // ------------------------------------------------

  app.patch<{ Params: { listingId: string } }>(
    "/me/product-listings/:listingId/pause",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      if (!request.user) {
        return reply.code(401).send({
          success: false,
          message: "Authentication required",
          error: { code: "UNAUTHORIZED" },
        });
      }

      const parsed = listingIdParamsSchema.safeParse(request.params);

      if (!parsed.success) {
        return reply.code(400).send({
          success: false,
          message: "Invalid listing ID",
          error: { code: "INVALID_LISTING_ID" },
        });
      }

      try {
        const listing = await pauseProductListing(
          new mongoose.Types.ObjectId(parsed.data.listingId),
          getContext(request),
        );

        return reply.code(200).send({
          success: true,
          message: "Product listing paused successfully",
          data: { listing },
        });
      } catch (error) {
        return handleProductListingError(error, request, reply);
      }
    },
  );

  // ------------------------------------------------
  // Archive product listing
  // ------------------------------------------------

  app.patch<{ Params: { listingId: string } }>(
    "/me/product-listings/:listingId/archive",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      if (!request.user) {
        return reply.code(401).send({
          success: false,
          message: "Authentication required",
          error: { code: "UNAUTHORIZED" },
        });
      }

      const parsed = listingIdParamsSchema.safeParse(request.params);

      if (!parsed.success) {
        return reply.code(400).send({
          success: false,
          message: "Invalid listing ID",
          error: { code: "INVALID_LISTING_ID" },
        });
      }

      try {
        const listing = await archiveProductListing(
          new mongoose.Types.ObjectId(parsed.data.listingId),
          getContext(request),
        );

        return reply.code(200).send({
          success: true,
          message: "Product listing archived successfully",
          data: { listing },
        });
      } catch (error) {
        return handleProductListingError(error, request, reply);
      }
    },
  );
};

export default productListingRoutes;
