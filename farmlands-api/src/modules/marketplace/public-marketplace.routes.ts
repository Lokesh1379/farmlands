import type { FastifyPluginAsync, FastifyRequest } from "fastify";
import { z } from "zod";
import { ProductGrade, ProductBuyerType } from "./product-listing.types.js";
import { getPublicProducts } from "./public-marketplace.service.js";

const productSortSchema = z.enum([
  "NEWEST",
  "OLDEST",
  "PRICE_LOW_TO_HIGH",
  "PRICE_HIGH_TO_LOW",
]);

const publicProductQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    state: z.string().trim().min(2).max(100).optional(),
    category: z.string().trim().min(1).max(100).optional(),
    search: z.string().trim().min(1).max(100).optional(),
    district: z.string().trim().min(2).max(100).optional(),
    grade: z.nativeEnum(ProductGrade).optional(),
    buyerType: z.nativeEnum(ProductBuyerType).optional(),
    city: z.string().trim().min(2).max(100).optional(),
    village: z.string().trim().min(2).max(100).optional(),
    minPrice: z.coerce.number().min(0).optional(),
    maxPrice: z.coerce.number().min(0).optional(),
    sortBy: productSortSchema.default("NEWEST"),
    lat: z.coerce.number().min(-90).max(90).optional(),
    lng: z.coerce.number().min(-180).max(180).optional(),
    radiusKm: z.coerce.number().min(1).max(500).optional(),
  })
  .strict()
  .refine(
    (data) => {
      const values = [data.lat, data.lng, data.radiusKm];

      return (
        values.every((value) => value === undefined) ||
        values.every((value) => value !== undefined)
      );
    },
    {
      message: "Latitude, longitude and radiusKm must be provided together",
      path: ["radiusKm"],
    },
  );
const publicMarketplaceRoutes: FastifyPluginAsync = async (app) => {
  // Browse and search active marketplace products
  app.get("/marketplace/products", async (request: FastifyRequest, reply) => {
    const parsed = publicProductQuerySchema.safeParse(request.query);

    if (!parsed.success) {
      return reply.code(400).send({
        success: false,
        message: "Invalid marketplace query parameters",
        error: {
          code: "VALIDATION_ERROR",
          details: parsed.error.flatten(),
        },
      });
    }

    try {
      const result = await getPublicProducts(parsed.data);

      return reply.code(200).send({
        success: true,
        message: "Marketplace products retrieved successfully",
        data: result,
      });
    } catch (error) {
      request.log.error(error);

      return reply.code(500).send({
        success: false,
        message: "Failed to retrieve marketplace products",
        error: {
          code: "INTERNAL_ERROR",
        },
      });
    }
  });
};

export default publicMarketplaceRoutes;
