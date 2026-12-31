// Only connects to a fresh disposable local replica set. No external credentials.
import { MongoMemoryReplSet } from "mongodb-memory-server";
import mongoose from "mongoose";
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";
const db = await MongoMemoryReplSet.create({
  binary: { version: "7.0.24" },
  replSet: {
    count: 1,
    args: process.platform === "win32" ? [] : ["--nounixsocket"],
  },
});
const uri = db.getUri("farm_demo");
Object.assign(process.env, {
  MONGODB_URI: uri,
  HOST: "127.0.0.1",
  NODE_ENV: "development",
  PORT: "4000",
  FRONTEND_URL: "http://127.0.0.1:3000",
  OTP_HASH_SECRET: randomBytes(32).toString("hex"),
  GOOGLE_CLIENT_ID: "demo",
  FARMLAND_DEMO_MAIL: "1",
  SMTP_HOST: "127.0.0.1",
  SMTP_PORT: "1025",
  SMTP_SECURE: "false",
  SMTP_USER: "demo",
  SMTP_PASSWORD: "demo",
  SMTP_FROM_EMAIL: "local@example.test",
  SMS_PROVIDER: "MOCK",
});
const mod = async (path) =>
  (await import("../dist/src/modules/" + path + ".js")).default;
let api;
try {
  const User = await mod("users/user.model"),
    Identity = await mod("auth/auth-identity.model"),
    Profile = await mod("user-profiles/user-profile.model"),
    Farm = await mod("farms/farm.model"),
    Crop = await mod("crops/crop.model"),
    Inventory = await mod("inventory/inventory.model"),
    Listing = await mod("marketplace/product-listing.model");
  const { hashPassword } =
    await import("../dist/src/modules/auth/password.service.js");
  await mongoose.connect(uri);
  const passwordHash = await hashPassword("Harvest2026!");
  for (const role of [
    "CUSTOMER",
    "FACTORY",
    "ORGANIZATION",
    "EXPERT",
    "ADMIN",
    "FARMER",
  ]) {
    const firstName = {
        FARMER: "Ravi",
        CUSTOMER: "Ananya",
        FACTORY: "Suresh",
        EXPERT: "Divya",
        ORGANIZATION: "Kiran",
        ADMIN: "Lokesh",
      }[role],
      lastName = "Reddy",
      email = role.toLowerCase() + "@example.test";
    const user = await User.create({
      firstName,
      lastName,
      email,
      role,
      status: "ACTIVE",
      adminRole: role === "ADMIN" ? "SUPER_ADMIN" : null,
      isEmailVerified: true,
    });
    const userId = user._id;
    await Identity.create({
      userId,
      provider: "EMAIL_PASSWORD",
      providerSubject: email,
      passwordHash,
      verifiedAt: new Date(),
    });
    await Profile.create({
      userId,
      firstName,
      lastName,
      displayName: firstName + " " + lastName,
    });
    if (role !== "FARMER") continue;
    const farmerId = userId,
      address = {
        village: "Pakala",
        district: "Chittoor",
        state: "Andhra Pradesh",
        country: "India",
      };
    const farm = await Farm.create({
      farmerId,
      farmName: "Pakala Valley Farm",
      address,
      ownershipType: "OWNED",
      totalArea: 20,
      areaUnit: "ACRE",
      status: "ACTIVE",
    });
    const farmId = farm._id;
    for (const [title, cropName, category, pricePerUnit, img] of [
      ["Red Onions", "Onion", "VEGETABLES", 28, 11],
      ["Robusta Bananas", "Banana", "FRUITS", 55, 12],
      ["Sona Masoori Rice", "Rice", "CEREALS", 74, 9],
      ["Royal Gala Apples", "Apple", "FRUITS", 170, 14],
      ["Fresh Spinach", "Spinach", "VEGETABLES", 45, 7],
      ["Ooty Carrots", "Carrot", "VEGETABLES", 56, 8],
      ["Banganapalli Mangoes", "Mango", "FRUITS", 110, 6],
      ["Vine Tomatoes", "Tomato", "VEGETABLES", 35, 5],
    ]) {
      const actualHarvestDate = new Date(Date.now() - 86400000);
      const crop = await Crop.create({
        farmId,
        farmerId,
        cropName,
        category,
        season: "RABI",
        cultivatedArea: 1,
        areaUnit: "ACRE",
        actualHarvestDate,
        status: "HARVESTED",
      });
      const cropId = crop._id;
      const item = await Inventory.create({
        farmId,
        farmerId,
        cropId,
        itemName: title,
        category: "HARVESTED_PRODUCE",
        unit: "KILOGRAM",
        quantity: 80,
        marketplaceReservedQuantity: 60,
        lowStockThreshold: 10,
        status: "ACTIVE",
      });
      await Listing.create({
        farmerId,
        farmId,
        cropId,
        inventoryId: item._id,
        title,
        category,
        cropName,
        grade: "STANDARD",
        availableQuantity: 60,
        saleUnit: "KILOGRAM",
        pricingType: img === 11 ? "NEGOTIABLE" : "FIXED",
        pricePerUnit,
        minimumOrderQuantity: 1,
        buyerType: "BOTH",
        status: "ACTIVE",
        harvestDate: actualHarvestDate,
        images: [
          {
            url: "http://127.0.0.1:3000/photos/" + img + ".jpg",
            displayOrder: 0,
          },
        ],
      });
    }
  }
  await mongoose.disconnect();
  api = spawn(process.execPath, ["dist/src/server.js"], { stdio: "inherit" });
  for (const sig of ["SIGTERM", "SIGINT"])
    process.on(sig, () => api.kill("SIGTERM"));
  const [code] = await once(api, "exit");
  process.exitCode = code ?? 0;
} finally {
  await mongoose.disconnect();
  await db.stop();
}
