import { describe, expect, it } from "vitest";
import { Types } from "mongoose";
import { redactSensitiveData } from "./audit-redaction.utils.js";

describe("redactSensitiveData", () => {
  it("should redact sensitive fields", () => {
    const input = {
      email: "admin@example.com",
      password: "secret123",
      passwordHash: "hashed-password",
      otp: "123456",
      token: "secret-token",
    };

    expect(redactSensitiveData(input)).toEqual({
      email: "admin@example.com",
      password: "[REDACTED]",
      passwordHash: "[REDACTED]",
      otp: "[REDACTED]",
      token: "[REDACTED]",
    });
  });

  it("should preserve MongoDB ObjectId instances", () => {
    const objectId = new Types.ObjectId();

    const result = redactSensitiveData({
      userId: objectId,
    });

    expect(result.userId).toBe(objectId);
    expect(result.userId).toBeInstanceOf(Types.ObjectId);
  });

  it("should preserve Buffer instances", () => {
    const buffer = Buffer.from("test-data");

    const result = redactSensitiveData({
      data: buffer,
    });

    expect(result.data).toBe(buffer);
    expect(Buffer.isBuffer(result.data)).toBe(true);
  });

  it("should preserve Map and Set instances", () => {
    const map = new Map([["role", "ADMIN"]]);
    const set = new Set(["FARMER", "CUSTOMER"]);

    const result = redactSensitiveData({ map, set });

    expect(result.map).toBe(map);
    expect(result.set).toBe(set);
  });

  it("should safely handle circular references", () => {
    const input: Record<string, unknown> = {
      password: "secret",
    };

    input.self = input;

    const result = redactSensitiveData(input);

    expect(result.password).toBe("[REDACTED]");
    expect(result.self).toBe(result);
  });

  it("should prevent prototype pollution keys", () => {
    const input = JSON.parse(
      '{"safe":"value","__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}}}',
    );

    const result = redactSensitiveData(input);

    expect(result.safe).toBe("value");
    expect(Object.hasOwn(result, "__proto__")).toBe(false);
    expect(Object.hasOwn(result, "constructor")).toBe(false);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it("should redact nested sensitive fields", () => {
    const input = {
      metadata: {
        session: {
          session_token: "secret",
          browser: "Chrome",
        },
      },
    };

    expect(redactSensitiveData(input)).toEqual({
      metadata: {
        session: {
          session_token: "[REDACTED]",
          browser: "Chrome",
        },
      },
    });
  });

  it("should redact sensitive fields inside arrays", () => {
    const input = {
      identities: [
        { provider: "EMAIL_PASSWORD", passwordHash: "secret" },
        { provider: "GOOGLE", idToken: "secret-token" },
      ],
    };

    expect(redactSensitiveData(input)).toEqual({
      identities: [
        { provider: "EMAIL_PASSWORD", passwordHash: "[REDACTED]" },
        { provider: "GOOGLE", idToken: "[REDACTED]" },
      ],
    });
  });

  it("should handle case and separator variations", () => {
    const input = {
      Password: "secret",
      session_token: "secret",
      clientSecret: "secret",
      "api-key": "secret",
    };

    expect(redactSensitiveData(input)).toEqual({
      Password: "[REDACTED]",
      session_token: "[REDACTED]",
      clientSecret: "[REDACTED]",
      "api-key": "[REDACTED]",
    });
  });

  it("should preserve normal values", () => {
    const input = {
      name: "John",
      role: "ADMIN",
      count: 10,
      active: true,
      empty: null,
    };

    expect(redactSensitiveData(input)).toEqual(input);
  });

  it("should preserve Date objects", () => {
    const date = new Date("2026-11-12T10:00:00.000Z");

    expect(redactSensitiveData({ createdAt: date })).toEqual({
      createdAt: date,
    });
  });

  it("should handle null and undefined", () => {
    expect(redactSensitiveData(null)).toBeNull();
    expect(redactSensitiveData(undefined)).toBeUndefined();
  });
});
