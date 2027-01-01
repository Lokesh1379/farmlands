import communityRoutes from "./modules/community/community.routes.js";
import Fastify from "fastify";
import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import { trustedProxy } from "./config/trusted-proxy.js";
import authRoutes from "./modules/auth/auth.routes.js";
import inventoryRoutes from "./modules/inventory/inventory.routes.js";

import { env } from "./config/env.js";
import adminInvitationRoutes from "./modules/auth/admin-invitations/admin-invitation.routes.js";
import {
  disconnectDatabase,
  isDatabaseConnected,
} from "./database/mongoose.js";
import adminManagementRoutes from "./modules/auth/admin-invitations/admin-management.routes.js";
import auditRoutes from "./modules/audit/audit.routes.js";
import userProfileRoutes from "./modules/user-profiles/user-profile.routes.js";
import farmerProfileRoutes from "./modules/farmers/farmer-profile.routes.js";
import farmRoutes from "./modules/farms/farm.routes.js";
import cropRoutes from "./modules/crops/crop.routes.js";
import productListingRoutes from "./modules/marketplace/product-listing.routes.js";
import publicMarketplaceRoutes from "./modules/marketplace/public-marketplace.routes.js";
import orderRoutes from "./modules/orders/order.routes.js";
export async function buildApp() {
  const app = Fastify({
    logger:
      env.NODE_ENV === "test"
        ? false
        : {
            level: env.NODE_ENV === "production" ? "info" : "debug",
          },
    trustProxy: trustedProxy(env.TRUSTED_PROXY_IP),
  });

  app.addHook("onRequest", async (request, reply) => {
    const path = request.routeOptions.url?.replace(/\/$/, "") || "";
    if (env.NODE_ENV !== "development") return;
    if (
      env.SMTP_HOST === "disabled" &&
      request.method === "POST" &&
      [
        "/api/v1/auth/register",
        "/api/v1/auth/resend-email-verification",
        "/api/v1/auth/forgot-password",
        "/api/v1/admin/invitations",
      ].includes(path)
    ) {
      return reply
        .code(503)
        .send({
          message:
            "Email delivery is disabled. Configure SMTP in farmlands-api/.env and restart.",
        });
    }
    if (
      env.SMS_PROVIDER === "DISABLED" &&
      /^\/api\/v1\/auth\/(otp\/|phone\/|forgot-password\/phone)/.test(path)
    ) {
      return reply
        .code(503)
        .send({
          message:
            "Phone delivery is disabled. Configure SMS_PROVIDER and restart.",
        });
    }
  });

  // Security headers
  await app.register(helmet);
  await app.register(cookie);
  // CORS
  await app.register(cors, {
    origin: env.FRONTEND_URL,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  });

  // Ordinary routes get separate budgets instead of sharing one global bucket.
  // Existing authentication overrides remain stricter. The aggregate cap still
  // bounds traffic from a single client across every route.
  app.addHook("onRoute", (route) => {
    if (route.config?.rateLimit === undefined) {
      route.config = { ...route.config, rateLimit: { max: 100, timeWindow: "1 minute" } };
    }
  });
  await app.register(rateLimit, {
    max: 100,
    timeWindow: "1 minute",
  });
  const aggregate = app.createRateLimit({ max: 600, timeWindow: "1 minute" });
  app.addHook("onRequest", async (request, reply) => {
    const limit = await aggregate(request);
    if (!limit.isAllowed && limit.isExceeded) {
      return reply
        .header("Retry-After", limit.ttlInSeconds)
        .header("X-RateLimit-Limit", limit.max)
        .header("X-RateLimit-Remaining", 0)
        .header("X-RateLimit-Reset", limit.ttlInSeconds)
        .code(429)
        .send({ success: false, message: "Too many requests. Please try again shortly." });
    }
  });
  await app.register(communityRoutes, { prefix: "/api/v1/community" });
  await app.register(authRoutes, {
    prefix: "/api/v1/auth",
  });

  await app.register(farmerProfileRoutes, {
    prefix: "/api/v1",
  });

  await app.register(inventoryRoutes, { prefix: "/api/v1" });
  await app.register(farmRoutes, { prefix: "/api/v1" });
  await app.register(cropRoutes, { prefix: "/api/v1" });
  await app.register(productListingRoutes, {
    prefix: "/api/v1",
  });
  await app.register(publicMarketplaceRoutes, {
    prefix: "/api/v1",
  });
  await app.register(orderRoutes, {
    prefix: "/api/v1",
  });
  await app.register(adminInvitationRoutes, {
    prefix: "/api/v1/admin/invitations",
  });
  await app.register(adminManagementRoutes, {
    prefix: "/api/v1/admin/administrators",
  });
  await app.register(auditRoutes, {
    prefix: "/api/v1/admin/audit-logs",
  });
  app.register(userProfileRoutes, {
    prefix: "/api/v1/users",
  });
  // Health check
  app.get("/api/v1/health", async (_request, reply) => {
    const databaseConnected = isDatabaseConnected();

    return reply.status(databaseConnected ? 200 : 503).send({
      success: databaseConnected,
      message: databaseConnected
        ? "FarmLand API is healthy"
        : "Database connection unavailable",
      services: {
        api: "running",
        database: databaseConnected ? "connected" : "disconnected",
      },
      environment: env.NODE_ENV,
      mode:
        process.env.FARMLAND_DEMO_MAIL === "1" && env.NODE_ENV === "development"
          ? "demo"
          : "configured",
      timestamp: new Date().toISOString(),
    });
  });

  // Disconnect database when Fastify closes
  app.addHook("onClose", async () => {
    await disconnectDatabase();
  });

  return app;
}
