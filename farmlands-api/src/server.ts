import { buildApp } from "./app.js";
import { env } from "./config/env.js";
import { connectDatabase, disconnectDatabase } from "./database/mongoose.js";
import { initializePasswordService } from "./modules/auth/password.service.js";
async function startServer() {
  let app: Awaited<ReturnType<typeof buildApp>> | undefined;

  try {
    // Connect to MongoDB first
    await connectDatabase();

    // Initialize password service
    await initializePasswordService();

    // Build Fastify application
    app = await buildApp();

    // Start HTTP server
    await app.listen({
      port: env.PORT,
      host: env.HOST,
    });

    app.log.info(`FarmLand API running at http://${env.HOST}:${env.PORT}`);
  } catch (error) {
    console.error("FarmLand startup failed:", error);

    if (app) {
      await app.close().catch(console.error);
    } else {
      await disconnectDatabase().catch(console.error);
    }

    process.exit(1);
  }

  let shuttingDown = false;

  const shutdown = async (signal: string) => {
    if (shuttingDown) return;

    shuttingDown = true;

    app!.log.info(`${signal} received. Shutting down...`);

    try {
      await app!.close();
      process.exit(0);
    } catch (error) {
      app!.log.error(error, "Shutdown failed");
      process.exit(1);
    }
  };

  process.once("SIGINT", () => void shutdown("SIGINT"));
  process.once("SIGTERM", () => void shutdown("SIGTERM"));
}

void startServer();
