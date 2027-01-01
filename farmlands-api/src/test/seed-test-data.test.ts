import mongoose from "mongoose";
import { afterAll, expect, it } from "vitest";
import {
  makeSeedData,
  seedTestData,
  summarize,
  groups,
} from "../../scripts/seed-test-data.js";
import { buildApp } from "../app.js";
import User from "../modules/users/user.model.js";
import { UserRole, UserStatus } from "../modules/users/user.types.js";
import Crop from "../modules/crops/crop.model.js";
import ProductListing from "../modules/marketplace/product-listing.model.js";
import Inventory from "../modules/inventory/inventory.model.js";
import Order from "../modules/orders/order.model.js";
import { CropCategory } from "../modules/crops/crop.types.js";

let app: Awaited<ReturnType<typeof buildApp>>;
afterAll(async () => {
  await app?.close();
});

it("plans exactly 35 requested accounts, 5 crops per farmer and five listings per supported category", () => {
  const data = makeSeedData(false);
  const counts = summarize(data);
  expect(counts.accounts).toEqual({
    FARMER: 5,
    FACTORY: 5,
    ORGANIZATION: 5,
    CUSTOMER: 20,
    EXPERT: 0,
  });
  expect(counts.crops).toBe(25);
  expect(counts.listings).toBe(55);
  expect(Object.keys(counts.listingCategories).sort()).toEqual(
    Object.values(CropCategory).sort(),
  );
  expect(Object.values(counts.listingCategories).every((c) => c === 5)).toBe(
    true,
  );
  for (const farmer of data.users.filter((x) => x.role === "FARMER")) {
    expect(
      data.crops.filter((c) => String(c.farmerId) === String(farmer._id)),
    ).toHaveLength(5);
  }
  const byInventory = new Map(
    data.inventory.map((row) => [String(row._id), row]),
  );
  for (const listing of data.listings) {
    const stock = byInventory.get(String(listing.inventoryId))!;
    expect(String(stock.cropId)).toBe(String(listing.cropId));
    expect(stock.marketplaceReservedQuantity).toBe(
      Number(listing.availableQuantity) + Number(listing.reservedQuantity),
    );
    expect(Number(stock.quantity)).toBeGreaterThanOrEqual(
      Number(stock.marketplaceReservedQuantity),
    );
  }
  expect(summarize(makeSeedData(true)).accounts.EXPERT).toBe(5);
});

it("seeds a real disposable MongoDB replica set, authenticates accounts, and preserves data on rerun", async () => {
  const password = "QA-Only-Pass2027!";
  await User.create({
    firstName: "Unrelated",
    lastName: "User",
    email: "unrelated@example.test",
    role: UserRole.CUSTOMER,
    status: UserStatus.ACTIVE,
  });
  const result = await seedTestData(password, true);
  expect(result.created).toBe(true);
  expect(await User.countDocuments()).toBe(41);
  expect(await Crop.countDocuments()).toBe(25);
  expect(await ProductListing.countDocuments()).toBe(55);
  expect(await Inventory.countDocuments()).toBe(95);
  expect(await Order.countDocuments()).toBe(10);
  const first = await ProductListing.findOne({ pricingType: "FIXED" });
  expect(first).toBeTruthy();
  await ProductListing.updateOne(
    { _id: first!._id },
    { $set: { title: "[TEST] edited during QA" } },
  );
  const again = await seedTestData(password, true);
  expect(again.created).toBe(false);
  expect(await ProductListing.countDocuments()).toBe(55);
  expect((await ProductListing.findById(first!._id))?.title).toBe(
    "[TEST] edited during QA",
  );
  const manifest = await mongoose.connection
    .db!.collection("farmland_qa_seed_runs")
    .findOne({ _id: "farmland-qa-v1" } as any);
  expect(manifest?.records.users).toHaveLength(40);
  app = await buildApp();
  await app.ready();
  for (const role of [
    "farmer",
    "factory",
    "organization",
    "customer",
    "expert",
  ]) {
    const login = await app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: { email: `qa.${role}01@farmland.example.test`, password },
    });
    expect(login.statusCode, login.body).toBe(200);
  }
  for (const { category } of groups) {
    const response = await app.inject({
      url: "/api/v1/marketplace/products?category=" + category + "&limit=100",
    });
    expect(response.statusCode, response.body).toBe(200);
    expect(response.json().data.products).toHaveLength(5);
  }
}, 60000);
