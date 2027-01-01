import { beforeAll, afterAll, expect, it } from "vitest";
import { buildApp } from "../app.js";
import { trustedProxy } from "../config/trusted-proxy.js";

let app: Awaited<ReturnType<typeof buildApp>>;
beforeAll(async () => {
  app = await buildApp();
  await app.ready();
});
afterAll(async () => {
  await app?.close();
});

it("isolates ordinary endpoint budgets and ignores forged forwarded addresses", async () => {
  const remoteAddress = "192.0.2.10";
  for (let i = 0; i < 100; i++) {
    const response = await app.inject({
      url: "/api/v1/health",
      remoteAddress,
      headers: { "x-forwarded-for": "198.51.100." + (i + 1) },
    });
    expect(response.statusCode).toBe(200);
  }
  const limited = await app.inject({
    url: "/api/v1/health",
    remoteAddress,
    headers: { "x-forwarded-for": "203.0.113.1" },
  });
  expect(limited.statusCode).toBe(429);
  expect(Number(limited.headers["retry-after"])).toBeGreaterThan(0);

  // Market traffic is not blocked just because the health budget was exhausted.
  expect((await app.inject({
    url: "/api/v1/marketplace/products?limit=1",
    remoteAddress,
  })).statusCode).toBe(200);
  expect((await app.inject({
    url: "/api/v1/health",
    remoteAddress: "192.0.2.11",
  })).statusCode).toBe(200);
});

it("retains the stricter login limit", async () => {
  const remoteAddress = "192.0.2.20";
  for (let i = 0; i < 10; i++) {
    const response = await app.inject({
      url: "/api/v1/auth/login",
      method: "POST",
      payload: {},
      remoteAddress,
    });
    expect(response.statusCode).toBe(400);
  }
  const limited = await app.inject({
    url: "/api/v1/auth/login",
    method: "POST",
    payload: {},
    remoteAddress,
  });
  expect(limited.statusCode).toBe(429);
  expect(Number(limited.headers["retry-after"])).toBeGreaterThan(0);
});

it("keeps an aggregate ceiling across endpoint buckets", async () => {
  const remoteAddress = "192.0.2.30";
  const paths = [
    "/api/v1/me/farms", "/api/v1/me/crops", "/api/v1/me/inventory",
    "/api/v1/me/orders", "/api/v1/me/farmer-profile", "/api/v1/me/product-listings",
  ];
  for (const url of paths) {
    for (let i = 0; i < 100; i++) {
      expect((await app.inject({ url, remoteAddress })).statusCode).toBe(401);
    }
  }
  const limited = await app.inject({ url: "/api/v1/health", remoteAddress });
  expect(limited.statusCode).toBe(429);
  expect(Number(limited.headers["retry-after"])).toBeGreaterThan(0);
});

it("trusts only the explicitly configured immediate proxy", () => {
  expect(trustedProxy("")).toBe(false);
  const trust = trustedProxy("127.0.0.1");
  if (!trust) throw Error("Expected a trust function");
  expect(trust("127.0.0.1", 0)).toBe(true);
  expect(trust("::ffff:127.0.0.1", 0)).toBe(true);
  expect(trust("127.0.0.1", 1)).toBe(false);
  expect(trust("192.0.2.1", 0)).toBe(false);
});
