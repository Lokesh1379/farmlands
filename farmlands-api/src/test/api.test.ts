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

it("reports database readiness", async () => {
  expect((await request("/health")).json().services.database).toBe("connected");
});

it.each([
  "/me/farms",
  "/me/crops",
  "/me/inventory",
  "/me/orders",
  "/me/farmer-profile",
  "/me/product-listings",
  "/users/me/profile",
  "/admin/audit-logs",
])("requires login for %s", async (path) => {
  expect((await request(path)).statusCode).toBe(401);
});

it.each(["limit=101", "lat=12", "minPrice=-1", "page=0", "sortBy=unknown"])(
  "rejects invalid search %s",
  async (query) => {
    expect((await request("/marketplace/products?" + query)).statusCode).toBe(
      400,
    );
  },
);

it("checks Argon2 password round trips", async () => {
  const hash = await hashPassword("sample-passphrase");
  expect(await verifyPassword("sample-passphrase", hash)).toBe(true);
  expect(await verifyPassword("wrong", hash)).toBe(false);
});

it("binds OTP to the destination and purpose", () => {
  const hash = hashOTP("one", "login", "123456");
  expect(verifyOTP("one", "login", "123456", hash)).toBe(true);
  expect(verifyOTP("two", "login", "123456", hash)).toBe(false);
  expect(verifyOTP("one", "reset", "123456", hash)).toBe(false);
});

it("invalidates revoked sessions", async () => {
  const { token } = await actor();
  expect(await validateSession(token)).toBeTruthy();
  await revokeSession(token);
  expect(await validateSession(token)).toBeNull();
});

it("denies existing sessions after suspension", async () => {
  const { user, token } = await actor();
  await User.updateOne({ _id: user._id }, { status: UserStatus.SUSPENDED });
  expect((await request("/me/farms", token)).statusCode).toBe(401);
});

it("rejects duplicate user email addresses", async () => {
  const { user } = await actor();
  await expect(
    User.create({
      firstName: "Other",
      lastName: "Person",
      role: user.role,
      email: user.email,
    }),
  ).rejects.toMatchObject({ code: 11000 });
});

it.each(Object.values(VerificationStatus))(
  "checks role and expiry for %s",
  async (status) => {
    const { user } = await actor();
    const userId = String(user._id);
    const record = await RoleVerification.create({
      userId,
      role: user.role,
      status,
      verifiedAt: new Date(),
    });
    expect(await isRoleVerified(userId, user.role)).toBe(status === "APPROVED");
    expect(await isRoleVerified(userId, UserRole.EXPERT)).toBe(false);
    await record.updateOne({ expiresAt: new Date(0) });
    expect(await isRoleVerified(userId, user.role)).toBe(false);
  },
);

it("keeps profiles private to the current user", async () => {
  const { user, token } = await actor();
  await Profile.create({
    userId: user._id,
    firstName: "Test",
    lastName: "Person",
    displayName: "Test Person",
  });
  expect((await request("/users/me/profile", token)).statusCode).toBe(200);
  expect(
    (await request("/users/me/profile", (await actor()).token)).statusCode,
  ).toBe(404);
  expect((await request("/me/farmer-profile", token)).statusCode).toBe(200);
});

const address = {
  village: "Pakala",
  district: "Chittoor",
  state: "Andhra Pradesh",
};
const deliveryAddress = {
  ...address,
  city: "Chittoor",
  postalCode: "517001",
  country: "India",
  recipientName: "Test Buyer",
  phone: "9000000000",
  addressLine1: "Main Road",
};

async function create(
  token: string,
  resource: string,
  payload: object,
  key: string,
) {
  const response = await request("/me/" + resource, token, "POST", payload);
  expect(response.statusCode, response.body).toBe(201);
  const id = response.json().data[key]._id;
  expect(id).toBeTruthy();
  return String(id);
}

async function harvest() {
  const { token } = await actor();
  const farmId = await create(
    token,
    "farms",
    {
      farmName: "Test Farm",
      ownershipType: "OWNED",
      totalArea: 3,
      areaUnit: "ACRE",
      address,
    },
    "farm",
  );
  const cropId = await create(
    token,
    "crops",
    {
      farmId,
      cropName: "Tomato",
      category: "VEGETABLES",
      season: "RABI",
      cultivatedArea: 1,
      areaUnit: "ACRE",
    },
    "crop",
  );
  const path = "/me/crops/" + cropId + "/status";
  expect(
    (await request(path, token, "PATCH", { status: "HARVESTED" })).statusCode,
  ).toBe(400);
  for (const status of ["SOWN", "GROWING", "HARVESTED"]) {
    if (status === "HARVESTED") {
      const dated = await request("/me/crops/" + cropId, token, "PATCH", {
        actualHarvestDate: "2025-05-15",
      });
      expect(dated.statusCode, dated.body).toBe(200);
    }
    const result = await request(path, token, "PATCH", { status });
    expect(result.statusCode, result.body).toBe(200);
  }
  const inventoryId = await create(
    token,
    "inventory",
    {
      farmId,
      cropId,
      itemName: "Fresh Tomato",
      category: "HARVESTED_PRODUCE",
      quantity: 10,
      unit: "KILOGRAM",
    },
    "inventory",
  );
  return { token, farmId, cropId, inventoryId };
}

it("separates farmer records and rejects customer farm access", async () => {
  const { farmId, cropId, inventoryId } = await harvest();
  const other = await actor();
  for (const path of [
    "farms/" + farmId,
    "crops/" + cropId,
    "inventory/" + inventoryId,
  ]) {
    expect((await request("/me/" + path, other.token)).statusCode).toBe(404);
  }
  expect(
    (await request("/me/farms", (await actor(UserRole.CUSTOMER)).token))
      .statusCode,
  ).toBe(403);
});

async function market() {
  const { token, inventoryId } = await harvest();
  const productListingId = await create(
    token,
    "product-listings",
    {
      inventoryId,
      title: "Local Tomato",
      saleUnit: "KILOGRAM",
      pricingType: "FIXED",
      pricePerUnit: 25,
      minimumOrderQuantity: 1,
      listingQuantity: 10,
    },
    "listing",
  );
  const response = await request(
    "/me/product-listings/" + productListingId + "/activate",
    token,
    "PATCH",
  );
  expect(response.statusCode, response.body).toBe(200);
  const buyer = await actor(UserRole.CUSTOMER);
  const buy = () =>
    request("/me/orders", buyer.token, "POST", {
      productListingId,
      quantity: 7,
      deliveryAddress,
    });
  return { token, inventoryId, productListingId, buy };
}

it("blocks archival and consumption of listed stock", async () => {
  const { token, inventoryId } = await market();
  const path = "/me/inventory/" + inventoryId;
  expect(
    (await request(path + "/archive", token, "PATCH")).json().error.code,
  ).toBe("INVENTORY_ARCHIVE_CONFLICT");
  expect(
    (
      await request(path + "/movements", token, "POST", {
        transactionType: "SALE",
        quantity: 1,
      })
    ).json().error.code,
  ).toBe("STOCK_RESERVED_FOR_MARKETPLACE");
});

it("excludes expired products from search, details and checkout", async () => {
  const { productListingId, buy } = await market();
  const url = "/marketplace/products?search=Tomato";
  expect((await request(url)).body).toContain(productListingId);
  await Listing.updateOne(
    { _id: productListingId },
    { expiryDate: new Date(0) },
  );
  expect((await request(url)).body).not.toContain(productListingId);
  expect(
    (await request("/marketplace/products/" + productListingId)).statusCode,
  ).toBe(404);
  expect((await buy()).statusCode).toBe(404);
});

it("prevents concurrent overselling and restores stock on rejection", async () => {
  const { token, productListingId, buy } = await market();
  const results = await Promise.all([buy(), buy()]);
  expect(
    results.map((r) => r.statusCode).sort(),
    results.map((r) => r.body).join(),
  ).toEqual([201, 409]);
  expect(await Listing.findById(productListingId)).toMatchObject({
    availableQuantity: 3,
    reservedQuantity: 7,
  });
  const order = results.find((r) => r.statusCode === 201)!.json().data.order;
  expect(order.items[0].subtotal).toBe(175);
  const archivePath = "/me/product-listings/" + productListingId + "/archive";
  expect((await request(archivePath, token, "PATCH")).statusCode).toBe(409);
  const rejection = await request(
    "/me/orders/" + order._id + "/reject",
    token,
    "PATCH",
    { cancellationReason: "FARMER_REJECTED" },
  );
  expect(rejection.statusCode, rejection.body).toBe(200);
  expect((await request(archivePath, token, "PATCH")).statusCode).toBe(200);
  expect(await Listing.findById(productListingId)).toMatchObject({
    availableQuantity: 10,
    reservedQuantity: 0,
  });
});

import { msg91Provider } from "../modules/auth/sms/msg91.provider.js";
const message = {
  phoneNumber: "+919000000000",
  otp: "012345",
  expiryMinutes: 5,
};
it("submits an OTP with its leading zero to the configured template", async () => {
  const provider = msg91Provider("example", "template", async (_, options) => {
    expect(JSON.parse(String(options?.body))).toEqual({
      template_id: "template",
      recipients: [{ mobiles: "919000000000", otp: "012345" }],
    });
    return Response.json({ type: "success", message: "request-id" });
  });
  expect(await provider.sendOTP(message)).toMatchObject({
    success: true,
    messageId: "request-id",
  });
});

it.each([200, 401, 429, 500])(
  "rejects SMS error payloads with status %i",
  async (status) => {
    const provider = msg91Provider("example", "template", async () =>
      Response.json({ type: "error", message: "invalid" }, { status }),
    );
    await expect(provider.sendOTP(message)).rejects.toThrow(/SMS provider/);
  },
);

it("denies ordinary accounts access to administrative operations", async () => {
  const { token } = await actor();
  expect((await request("/admin/administrators", token)).statusCode).toBe(403);
  expect((await request("/admin/audit-logs", token)).statusCode).toBe(403);
  const invitation = await request("/admin/invitations", token, "POST", {});
  expect(invitation.statusCode).toBe(403);
});

it("publishes the district but excludes precise farm location and street-level details", async () => {
  const { productListingId } = await market();
  const response = await request("/marketplace/products/" + productListingId);
  expect(response.statusCode).toBe(200);
  const farm = response.json().data.farm;
  expect(farm).not.toHaveProperty("location");
  expect(farm.address).toEqual({
    district: "Chittoor",
    state: "Andhra Pradesh",
    country: "India",
  });
});

it("returns the committed stock balance and exactly one sale entry", async () => {
  const { token, inventoryId } = await harvest();
  const path = "/me/inventory/" + inventoryId;
  const movement = await request(path + "/movements", token, "POST", {
    transactionType: "SALE",
    quantity: 3,
  });
  expect(movement.statusCode, movement.body).toBe(201);
  expect(movement.json().data.inventory.quantity).toBe(7);
  expect(movement.json().data.transaction).toMatchObject({
    previousQuantity: 10,
    newQuantity: 7,
  });
  expect((await request(path, token)).json().data.inventory.quantity).toBe(7);
  const history = (await request(path + "/transactions", token)).json().data
    .transactions;
  expect(
    history.filter(
      (t: { transactionType: string }) => t.transactionType === "SALE",
    ),
  ).toHaveLength(1);
});
