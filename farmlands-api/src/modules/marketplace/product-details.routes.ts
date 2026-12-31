import type { FastifyPluginAsync } from "fastify";
import mongoose from "mongoose";

import {
  getPublicProductDetails,
  ProductDetailsServiceError,
} from "./product-details.service.js";

const productDetailsRoutes: FastifyPluginAsync = async (app) => {
  app.get("/marketplace/products/:productId", async (request, reply) => {
    const { productId } = request.params as {
      productId: string;
    };

    if (!mongoose.isValidObjectId(productId)) {
      return reply.code(400).send({
        success: false,
        message: "Invalid product ID",
        error: {
          code: "INVALID_PRODUCT_ID",
        },
      });
    }

    try {
      const result = await getPublicProductDetails(
        new mongoose.Types.ObjectId(productId),
      );

      return reply.code(200).send({
        success: true,
        message: "Product details retrieved successfully",
        data: result,
      });
    } catch (error) {
      if (error instanceof ProductDetailsServiceError) {
        return reply.code(404).send({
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
        message: "Failed to retrieve product details",
        error: {
          code: "INTERNAL_ERROR",
        },
      });
    }
  });
};

export default productDetailsRoutes;
