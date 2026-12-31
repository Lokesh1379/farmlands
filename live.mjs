import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
const api = "http://127.0.0.1:4000",
  web = "http://localhost:3000";
const children = [];
let stopping = false;
function stop() {
  if (stopping) return;
  stopping = true;
  for (const child of children)
    if (child.exitCode === null) child.kill("SIGTERM");
}
function start(cwd, args, env) {
  const child = spawn(process.execPath, args, { cwd, env, stdio: "inherit" });
  children.push(child);
  child.once("exit", () => {
    if (!stopping) {
      process.exitCode = 1;
      stop();
    }
  });
  child.once("error", () => {
    console.error("Cannot launch " + cwd);
    process.exitCode = 1;
    stop();
  });
}
async function check(origin) {
  const res = await fetch(origin + "/api/v1/health", {
    signal: AbortSignal.timeout(3000),
    redirect: "error",
  });
  const status = await res.json();
  if (
    !res.ok ||
    status.services?.database !== "connected" ||
    status.mode !== "configured"
  )
    throw Error(
      "Expected the configured database at " +
        origin +
        ". Stop any demo or older API.",
    );
  return status;
}
async function wait(origin) {
  for (let i = 0; i < 100 && !stopping; i++) {
    try {
      await check(origin);
      return;
    } catch {
      await delay(450);
    }
  }
  throw Error(
    "Could not verify the configured database through " +
      origin +
      ". Check the server messages above.",
  );
}
async function verify() {
  for (const origin of [api, web]) {
    await check(origin);
    const result = await fetch(
      origin + "/api/v1/marketplace/products?limit=1",
      { signal: AbortSignal.timeout(10000) },
    );
    const json = await result.json();
    if (!result.ok || !Array.isArray(json.data?.products))
      throw Error("Marketplace unavailable at " + origin);
    console.log(
      origin +
        "  Database connected. Marketplace listings: " +
        json.data.pagination.total,
    );
  }
  console.log("Open " + web + " and sign in with your existing account.");
}
async function run() {
  if (process.argv.includes("--check")) return verify();
  if (!existsSync("farmlands-api/.env"))
    throw Error(
      "Run npm run configure and set MONGODB_URI in farmlands-api/.env.",
    );
  const settings = parseEnv(readFileSync("farmlands-api/.env", "utf8"));
  if (
    !settings.MONGODB_URI?.startsWith("mongodb+srv://") &&
    !settings.MONGODB_URI?.startsWith("mongodb://")
  )
    throw Error(
      "Missing or invalid MONGODB_URI in farmlands-api/.env. Use your Atlas driver URI.",
    );
  let dbName;
  try {
    dbName = new URL(settings.MONGODB_URI).pathname.slice(1);
  } catch {
    throw Error(
      "Check the MongoDB URI. Encode special characters in the username and password.",
    );
  }
  if (
    !dbName ||
    dbName.includes("/") ||
    ["admin", "local", "config"].includes(dbName)
  )
    throw Error(
      "Specify the existing database name in MONGODB_URI before the question mark.",
    );
  if (!settings.OTP_HASH_SECRET || settings.OTP_HASH_SECRET.length < 32)
    throw Error(
      "Set OTP_HASH_SECRET to at least 32 characters in farmlands-api/.env.",
    );
  if (settings.NODE_ENV && settings.NODE_ENV !== "development")
    throw Error("This local launcher requires NODE_ENV=development.");
  for (const port of [3000, 4000]) {
    const socket = createServer().listen(port, "127.0.0.1");
    try {
      await once(socket, "listening");
    } catch {
      throw Error(
        "Stop the existing server on port " + port + " before launching.",
      );
    }
    socket.close();
    await once(socket, "close");
  }
  console.log(
    "Starting Fastify using farmlands-api/.env. No demo database or seed script.",
  );
  start("farmlands-api", ["--import", "tsx", "src/server.ts"], {
    ...process.env,
    ...settings,
    NODE_ENV: "development",
    HOST: "127.0.0.1",
    PORT: "4000",
    FRONTEND_URL: web,
    FARMLAND_DEMO_MAIL: "0",
    FARMLAND_LOCAL: "1",
  });
  await wait(api);
  const frontend = {
    ...process.env,
    NODE_ENV: "development",
    FARMLAND_API_ORIGIN: api,
    NEXT_PUBLIC_GOOGLE_CLIENT_ID: settings.GOOGLE_CLIENT_ID || "",
  };
  for (const key of Object.keys(settings))
    if (
      ![
        "NODE_ENV",
        "FARMLAND_API_ORIGIN",
        "NEXT_PUBLIC_GOOGLE_CLIENT_ID",
      ].includes(key)
    )
      delete frontend[key];
  start(
    "farmlands-web",
    [
      "node_modules/next/dist/bin/next",
      "dev",
      "--webpack",
      "--hostname",
      "127.0.0.1",
      "--port",
      "3000",
    ],
    frontend,
  );
  await wait(web);
  await verify();
}
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
run().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
  stop();
});
