import { AdminRole } from "../modules/auth/permissions/permission.types.js";
import { VerificationStatus } from "../modules/verification/verification.types.js";
import { beforeAll, afterAll, it, expect } from "vitest";
import { buildApp } from "../app.js";
import User from "../modules/users/user.model.js";
import { UserRole, UserStatus } from "../modules/users/user.types.js";
import {
  createSession,
  revokeSession,
  validateSession,
} from "../modules/auth/session.service.js";
import {
  hashPassword,
  verifyPassword,
} from "../modules/auth/password.service.js";
import { hashOTP, verifyOTP } from "../modules/auth/otp.service.js";
import {
  RoleVerification,
  isRoleVerified,
} from "../modules/verification/verification.service.js";
import Listing from "../modules/marketplace/product-listing.model.js";
import Profile from "../modules/user-profiles/user-profile.model.js";

let app: Awaited<ReturnType<typeof buildApp>>;
beforeAll(async () => {
  app = await buildApp();
  await app.ready();
});
afterAll(async () => {
  await app?.close();
});

async function actor(role = UserRole.FARMER) {
  const user = await User.create({
    firstName: "Test",
    lastName: "Person",
    role,
    status: UserStatus.ACTIVE,
    email: crypto.randomUUID() + "@example.invalid",
  });
  const { token } = await createSession({
    userId: user._id,
    expiresAt: new Date(Date.now() + 600000),
  });
  return { user, token };
}

function request(
  url: string,
  token?: string,
  method: "GET" | "POST" | "PATCH" = "GET",
  payload?: object,
) {
  return app.inject({
    url: "/api/v1" + url,
    method,
    payload,
    cookies: token ? { farmland_session: token } : {},
  });
}

const communityPost = {
  title: "Field day",
  description: "Spring planting workshop",
  location: "Pakala",
  remaining: 2,
  price: 100,
  until: "2099-01-01",
};
it.each([
  ["DONATION", UserRole.FARMER, UserRole.ORGANIZATION],
  ["VISIT", UserRole.FARMER, UserRole.CUSTOMER],
  ["PROCUREMENT", UserRole.FACTORY, UserRole.FARMER],
  ["CONSULTATION", UserRole.EXPERT, UserRole.FARMER],
] as const)(
  "handles %s reservation, cancellation, communication and fulfilment",
  async (kind, ownerRole, buyerRole) => {
    const owner = await actor(ownerRole),
      buyer = await actor(buyerRole),
      stranger = await actor(UserRole.CUSTOMER);
    if (ownerRole === UserRole.EXPERT) {
      expect(
        (
          await request("/community/posts", owner.token, "POST", {
            ...communityPost,
            kind,
          })
        ).statusCode,
      ).toBe(403);
      await RoleVerification.create({
        userId: String(owner.user._id),
        role: ownerRole,
        status: VerificationStatus.APPROVED,
        verifiedAt: new Date(),
      });
    }
    const response = await request("/community/posts", owner.token, "POST", {
      ...communityPost,
      kind,
    });
    expect(response.statusCode, response.body).toBe(200);
    const post = response.json().data.post;
    if (kind === "DONATION") expect(post.price).toBe(0);
    const reserve = () =>
      request(
        "/community/posts/" + post._id + "/request",
        buyer.token,
        "POST",
        { quantity: 2 },
      );
    const results = await Promise.all([reserve(), reserve()]);
    expect(results.map((x) => x.statusCode).sort()).toEqual([200, 409]);
    const id = results.find((x) => x.statusCode === 200)!.json().data
      .booking._id;
    const cancel = () =>
      request("/community/requests/" + id, buyer.token, "PATCH", {
        status: "CANCELLED",
      });
    expect((await cancel()).statusCode).toBe(200);
    expect((await cancel()).statusCode).toBe(409);
    const next = await reserve();
    expect(next.statusCode).toBe(200);
    const path = "/community/requests/" + next.json().data.booking._id;
    expect(
      (
        await request(path + "/messages", buyer.token, "POST", {
          text: "Hello",
        })
      ).statusCode,
    ).toBe(200);
    expect(
      (
        await request(path + "/messages", stranger.token, "POST", {
          text: "Hello",
        })
      ).statusCode,
    ).toBe(409);
    expect((await request("/community/requests", owner.token)).body).toContain(
      "Hello",
    );
    expect(
      (await request("/community/requests", stranger.token)).json().data
        .requests,
    ).toHaveLength(0);
    for (const status of ["CONFIRMED", "COMPLETED"])
      expect(
        (await request(path, owner.token, "PATCH", { status })).statusCode,
      ).toBe(200);
  },
);
it("allows only super admins to approve a pending verification", async () => {
  const expert = await actor(UserRole.EXPERT);
  const res = await request("/community/verification", expert.token, "POST");
  expect(res.statusCode).toBe(200);
  const id = (await request("/community/verification", expert.token)).json()
    .data.records[0]._id;
  const path = "/community/verification/" + id;
  expect(
    (await request(path, expert.token, "PATCH", { status: "APPROVED" }))
      .statusCode,
  ).toBe(403);
  const admin = await User.create({
    firstName: "Site",
    lastName: "Admin",
    role: UserRole.ADMIN,
    adminRole: AdminRole.SUPER_ADMIN,
    status: UserStatus.ACTIVE,
    email: "admin@example.invalid",
  });
  const { token } = await createSession({
    userId: admin._id,
    expiresAt: new Date(Date.now() + 600000),
  });
  expect(
    (await request(path, token, "PATCH", { status: "APPROVED" })).statusCode,
  ).toBe(200);
  expect(await isRoleVerified(String(expert.user._id), UserRole.EXPERT)).toBe(
    true,
  );
});
