import mongoose, { Types } from "mongoose";
import { describe, expect, it } from "vitest";

import AuthIdentity from "../auth/auth-identity.model.js";
import { AuthProvider } from "../auth/auth.types.js";

describe("AuthIdentity Model - Unique Constraints", () => {
  it("should create the first Google identity successfully", async () => {
    const userId = new Types.ObjectId();

    const identity = await AuthIdentity.create({
      userId,
      provider: AuthProvider.GOOGLE,
      providerSubject: "google-user-001",
      verifiedAt: new Date(),
    });

    expect(identity).toBeDefined();
    expect(identity.userId.toString()).toBe(userId.toString());
    expect(identity.provider).toBe(AuthProvider.GOOGLE);
    expect(identity.providerSubject).toBe("google-user-001");
  });

  it("should reject the same Google identity for another user", async () => {
    const firstUserId = new Types.ObjectId();
    const secondUserId = new Types.ObjectId();

    await AuthIdentity.create({
      userId: firstUserId,
      provider: AuthProvider.GOOGLE,
      providerSubject: "google-user-002",
    });

    await expect(
      AuthIdentity.create({
        userId: secondUserId,
        provider: AuthProvider.GOOGLE,
        providerSubject: "google-user-002",
      }),
    ).rejects.toMatchObject({
      code: 11000,
    });
  });

  it("should reject a second Google identity for the same user", async () => {
    const userId = new Types.ObjectId();

    await AuthIdentity.create({
      userId,
      provider: AuthProvider.GOOGLE,
      providerSubject: "google-user-003",
    });

    await expect(
      AuthIdentity.create({
        userId,
        provider: AuthProvider.GOOGLE,
        providerSubject: "google-user-004",
      }),
    ).rejects.toMatchObject({
      code: 11000,
    });
  });

  it("should allow different Google identities for different users", async () => {
    const firstUserId = new Types.ObjectId();
    const secondUserId = new Types.ObjectId();

    const identities = await AuthIdentity.create([
      {
        userId: firstUserId,
        provider: AuthProvider.GOOGLE,
        providerSubject: "google-user-005",
      },
      {
        userId: secondUserId,
        provider: AuthProvider.GOOGLE,
        providerSubject: "google-user-006",
      },
    ]);

    expect(identities).toHaveLength(2);
  });

  it("should reject duplicate email identities across users", async () => {
    const firstUserId = new Types.ObjectId();
    const secondUserId = new Types.ObjectId();

    await AuthIdentity.create({
      userId: firstUserId,
      provider: AuthProvider.EMAIL_PASSWORD,
      providerSubject: "farmer@example.com",
      passwordHash: "test-argon2-hash",
    });

    await expect(
      AuthIdentity.create({
        userId: secondUserId,
        provider: AuthProvider.EMAIL_PASSWORD,
        providerSubject: "farmer@example.com",
        passwordHash: "another-test-hash",
      }),
    ).rejects.toMatchObject({
      code: 11000,
    });
  });
});
