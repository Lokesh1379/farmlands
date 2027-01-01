import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { config } from "dotenv";
import mongoose, { Types, type Model } from "mongoose";
import { read } from "read";
import User from "../src/modules/users/user.model.js";
import Profile from "../src/modules/user-profiles/user-profile.model.js";
import FarmerProfile from "../src/modules/farmers/farmer-profile.model.js";
import Identity from "../src/modules/auth/auth-identity.model.js";
import { AuthProvider } from "../src/modules/auth/auth.types.js";
import Farm from "../src/modules/farms/farm.model.js";
import Crop from "../src/modules/crops/crop.model.js";
import Inventory from "../src/modules/inventory/inventory.model.js";
import Movement from "../src/modules/inventory/inventory-transaction.model.js";
import Listing from "../src/modules/marketplace/product-listing.model.js";
import Order from "../src/modules/orders/order.model.js";
import { RoleVerification } from "../src/modules/verification/verification.service.js";
import { hashPassword } from "../src/modules/auth/password.service.js";
// Register the existing community models, without starting an API server.
import "../src/modules/community/community.routes.js";

const SEED = "farmland-qa-v1";
const marker = "[TEST]";
const id = (key: string) =>
  new Types.ObjectId(
    createHash("sha256")
      .update(SEED + ":" + key)
      .digest("hex")
      .slice(0, 24),
  );
const at = (days: number) => new Date(Date.now() + days * 86400000);
type Row = Record<string, unknown>;
type Role = "FARMER" | "FACTORY" | "ORGANIZATION" | "CUSTOMER" | "EXPERT";
const locations = [
  {
    city: "Pakala",
    district: "Chittoor",
    state: "Andhra Pradesh",
    postalCode: "517112",
    country: "India",
    village: "Pakala",
  },
  {
    city: "Guntur",
    district: "Guntur",
    state: "Andhra Pradesh",
    postalCode: "522001",
    country: "India",
    village: "Guntur",
  },
  {
    city: "Warangal",
    district: "Warangal",
    state: "Telangana",
    postalCode: "506002",
    country: "India",
    village: "Warangal",
  },
  {
    city: "Coimbatore",
    district: "Coimbatore",
    state: "Tamil Nadu",
    postalCode: "641001",
    country: "India",
    village: "Coimbatore",
  },
  {
    city: "Palakkad",
    district: "Palakkad",
    state: "Kerala",
    postalCode: "678001",
    country: "India",
    village: "Palakkad",
  },
];
const firstNames = [
  "Ravi",
  "Lakshmi",
  "Suresh",
  "Meena",
  "Anil",
  "Ananya",
  "Arjun",
  "Kavya",
  "Priya",
  "Rahul",
  "Divya",
  "Kiran",
  "Vijay",
  "Neha",
  "Mohan",
  "Asha",
  "Deepak",
  "Nisha",
  "Manoj",
  "Sneha",
];
const farmNames = [
  "Pakala Valley",
  "Krishna Delta",
  "Kakatiya Fields",
  "Kongu Green",
  "Malabar Harvest",
];
const factoryNames = [
  "Delta Food Mill",
  "South Spice Works",
  "Deccan Agri Foods",
  "Kongu Oil Mill",
  "Malabar Produce Processing",
];
const orgNames = [
  "Harvest Share",
  "Village Food Network",
  "Green Fields Trust",
  "Rural Harvest Circle",
  "Community Kitchen Network",
];
type Group = {
  category: string;
  crops: [string, string];
  prices: [number, number];
  variants: [string[], string[]];
};
// Five sale variants for every supported backend crop category, tied to two crop records.
export const groups: Group[] = [
  {
    category: "VEGETABLES",
    crops: ["Tomato", "Brinjal"],
    prices: [28, 38],
    variants: [
      [
        "Tomatoes - premium",
        "Tomatoes - standard",
        "Tomatoes - processing grade",
      ],
      ["Brinjal - premium", "Brinjal - standard"],
    ],
  },
  {
    category: "CEREALS",
    crops: ["Rice", "Maize"],
    prices: [52, 25],
    variants: [
      [
        "Sona Masoori rice - premium",
        "Sona Masoori rice - standard",
        "Sona Masoori rice - bulk",
      ],
      ["Yellow maize - standard", "Yellow maize - bulk"],
    ],
  },
  {
    category: "FRUITS",
    crops: ["Mango", "Banana"],
    prices: [80, 35],
    variants: [
      [
        "Banganapalli mango - premium",
        "Banganapalli mango - standard",
        "Banganapalli mango - processing grade",
      ],
      ["Robusta banana - premium", "Robusta banana - standard"],
    ],
  },
  {
    category: "SPICES",
    crops: ["Chilli", "Turmeric"],
    prices: [155, 130],
    variants: [
      [
        "Guntur dry chilli - premium",
        "Guntur dry chilli - standard",
        "Guntur dry chilli - bulk",
      ],
      ["Turmeric fingers - premium", "Turmeric fingers - standard"],
    ],
  },
  {
    category: "PULSES",
    crops: ["Pigeon pea", "Green gram"],
    prices: [88, 95],
    variants: [
      ["Toor whole - premium", "Toor whole - standard", "Toor whole - bulk"],
      ["Whole green gram - premium", "Whole green gram - standard"],
    ],
  },
  {
    category: "FLOWERS",
    crops: ["Marigold", "Jasmine"],
    prices: [65, 180],
    variants: [
      ["Marigold - premium", "Marigold - standard", "Marigold - bulk"],
      ["Jasmine - premium", "Jasmine - standard"],
    ],
  },
  {
    category: "OILSEEDS",
    crops: ["Groundnut", "Sesame"],
    prices: [72, 110],
    variants: [
      [
        "Groundnut pods - premium",
        "Groundnut pods - standard",
        "Groundnut pods - bulk",
      ],
      ["Sesame seeds - premium", "Sesame seeds - standard"],
    ],
  },
  {
    category: "FIBER_CROPS",
    crops: ["Cotton", "Jute"],
    prices: [69, 48],
    variants: [
      ["Seed cotton - premium", "Seed cotton - standard", "Seed cotton - bulk"],
      ["Jute fibre - premium", "Jute fibre - standard"],
    ],
  },
  {
    category: "PLANTATION_CROPS",
    crops: ["Coconut", "Coffee"],
    prices: [36, 230],
    variants: [
      ["Coconut - premium", "Coconut - standard", "Coconut - bulk"],
      ["Coffee cherries - premium", "Coffee cherries - standard"],
    ],
  },
  {
    category: "MEDICINAL_PLANTS",
    crops: ["Aloe vera", "Tulsi"],
    prices: [24, 55],
    variants: [
      [
        "Aloe vera leaves - premium",
        "Aloe vera leaves - standard",
        "Aloe vera leaves - bulk",
      ],
      ["Tulsi leaves - premium", "Tulsi leaves - standard"],
    ],
  },
  {
    category: "OTHER",
    crops: ["Lemongrass", "Fodder sorghum"],
    prices: [42, 16],
    variants: [
      ["Lemongrass - premium", "Lemongrass - standard", "Lemongrass - bulk"],
      ["Fodder sorghum - standard", "Fodder sorghum - bulk"],
    ],
  },
];
const userId = (role: Role, n: number) => id(`user:${role}:${n}`);
const email = (role: Role, n: number) =>
  `qa.${role.toLowerCase()}${String(n + 1).padStart(2, "0")}@farmland.example.test`;

export function makeSeedData(withExperts: boolean, hashes: string[] = []) {
  const users: Row[] = [],
    profiles: Row[] = [],
    identities: Row[] = [],
    farmerProfiles: Row[] = [],
    farms: Row[] = [],
    crops: Row[] = [],
    inventory: Row[] = [],
    movements: Row[] = [],
    listings: Row[] = [],
    orders: Row[] = [],
    posts: Row[] = [],
    bookings: Row[] = [],
    verifications: Row[] = [];
  const roles: [Role, number][] = [
    ["FARMER", 5],
    ["FACTORY", 5],
    ["ORGANIZATION", 5],
    ["CUSTOMER", 20],
    ...(withExperts ? [["EXPERT", 5] as [Role, number]] : []),
  ];
  for (const [role, count] of roles) {
    for (let n = 0; n < count; n++) {
      const _id = userId(role, n),
        addr = locations[n % 5];
      const firstName =
        role === "FACTORY"
          ? factoryNames[n]
          : role === "ORGANIZATION"
            ? orgNames[n]
            : firstNames[n % firstNames.length];
      const lastName = "Test";
      users.push({
        _id,
        firstName,
        lastName,
        email: email(role, n),
        role,
        status: "ACTIVE",
        isEmailVerified: true,
        isPhoneVerified: false,
      });
      profiles.push({
        _id: id(`profile:${role}:${n}`),
        userId: _id,
        firstName,
        lastName,
        displayName: `${marker} ${firstName} ${lastName}`,
        preferredLanguage: ["en", "te", "hi", "ta", "ml"][n % 5],
        address: addr,
      });
      identities.push({
        _id: id(`identity:${role}:${n}`),
        userId: _id,
        provider: "EMAIL_PASSWORD",
        providerSubject: email(role, n),
        passwordHash: hashes[users.length - 1],
        verifiedAt: at(-7),
      });
      if (role === "EXPERT")
        verifications.push({
          _id: id("verification:expert:" + n),
          userId: String(_id),
          role,
          status: n < 3 ? "APPROVED" : "PENDING",
          ...(n < 3 ? { verifiedAt: at(-1) } : {}),
        });
      if (role === "FARMER") {
        farmerProfiles.push({
          _id: id("farmer-profile:" + n),
          userId: _id,
          farmingExperienceYears: 5 + n * 3,
          primaryFarmingType: "MIXED",
          farmingPractices: ["CONVENTIONAL"],
          primaryOccupation: "FARMING",
          verificationStatus: "NOT_STARTED",
          profileCompletionPercentage: 75,
        });
        farms.push({
          _id: id("farm:" + n),
          farmerId: _id,
          farmName: marker + " " + farmNames[n] + " Farm",
          address: addr,
          ownershipType: n % 2 ? "LEASED" : "OWNED",
          totalArea: 15 + n * 2,
          areaUnit: "ACRE",
          status: "ACTIVE",
        });
      }
    }
  }
  function addStock(row: Row, txn: "HARVEST" | "PURCHASE") {
    inventory.push(row);
    movements.push({
      _id: id("movement:" + String(row._id)),
      inventoryId: row._id,
      farmerId: row.farmerId,
      transactionType: txn,
      quantity: row.quantity,
      previousQuantity: 0,
      newQuantity: row.quantity,
      referenceType: txn === "HARVEST" ? "CROP" : "PURCHASE",
      referenceId: row.cropId ?? null,
      notes: marker + " Initial test stock",
    });
  }
  groups.forEach((group, g) =>
    group.crops.forEach((cropName, c) => {
      const i = g * 2 + c,
        farmer = i % 5,
        farmerId = userId("FARMER", farmer),
        farmId = id("farm:" + farmer),
        cropId = id("crop:" + i);
      crops.push({
        _id: cropId,
        farmerId,
        farmId,
        cropName,
        category: group.category,
        season: ["RABI", "KHARIF", "YEAR_ROUND"][i % 3],
        cultivatedArea: 1.5,
        areaUnit: "ACRE",
        sowingDate: at(-110),
        expectedHarvestDate: at(-3),
        actualHarvestDate: at(-3),
        status: "HARVESTED",
        notes: marker + " Synthetic harvested crop for QA",
      });
      group.variants[c].forEach((title, v) => {
        const key = i + ":" + v,
          inventoryId = id("inventory:" + key),
          listingId = id("listing:" + key);
        const pricingType = title.endsWith("bulk")
          ? "BULK"
          : v === 0
            ? "FIXED"
            : "NEGOTIABLE";
        const pricePerUnit = group.prices[c] + (v === 0 ? 5 : 0),
          quantity = 160 + g * 10 + v * 20,
          reserved = 100 + g * 5;
        const grade = v === 0 ? "PREMIUM" : v === 1 ? "STANDARD" : "GRADE_B";
        addStock(
          {
            _id: inventoryId,
            farmerId,
            farmId,
            cropId,
            itemName: title,
            category: "HARVESTED_PRODUCE",
            unit: "KILOGRAM",
            quantity,
            marketplaceReservedQuantity: reserved,
            lowStockThreshold: 10,
            status: "ACTIVE",
            notes: marker + " Synthetic produce lot",
          },
          "HARVEST",
        );
        listings.push({
          _id: listingId,
          farmerId,
          farmId,
          cropId,
          inventoryId,
          title: marker + " " + title,
          description:
            marker +
            " Fictional QA listing; not for real purchases or delivery.",
          category: group.category,
          cropName,
          grade,
          availableQuantity: reserved,
          reservedQuantity: 0,
          soldQuantity: 0,
          saleUnit: "KILOGRAM",
          pricingType,
          pricePerUnit,
          minimumOrderQuantity: 1,
          bulkPricing:
            pricingType === "BULK"
              ? [
                  {
                    minimumQuantity: 25,
                    pricePerUnit: Math.round(pricePerUnit * 0.95 * 100) / 100,
                  },
                  {
                    minimumQuantity: 50,
                    pricePerUnit: Math.round(pricePerUnit * 0.9 * 100) / 100,
                  },
                ]
              : [],
          buyerType: "BOTH",
          harvestDate: at(-3),
          status: "ACTIVE",
          images: [],
        });
      });
    }),
  );
  // Five crop records per farmer; the last three cover active crop lifecycle states.
  ["PLANNED", "SOWN", "GROWING"].forEach((status, j) => {
    const i = 22 + j,
      farmer = i % 5;
    crops.push({
      _id: id("crop:" + i),
      farmerId: userId("FARMER", farmer),
      farmId: id("farm:" + farmer),
      cropName: ["Okra", "Finger millet", "Coriander"][j],
      category: ["VEGETABLES", "CEREALS", "SPICES"][j],
      season: "RABI",
      cultivatedArea: 1,
      areaUnit: "ACRE",
      sowingDate: status === "PLANNED" ? null : at(-14),
      expectedHarvestDate: at(60),
      status,
      notes: marker + " Lifecycle test",
    });
  });
  const supplies = [
    ["Seed packets", "SEEDS", "PACKET"],
    ["Compost", "FERTILIZERS", "KILOGRAM"],
    ["Crop protection supplies", "CROP_PROTECTION", "PACKET"],
    ["Pest management supplies", "PESTICIDES", "BOTTLE"],
    ["Hand tools", "EQUIPMENT", "PIECE"],
    ["Farm equipment", "MACHINERY", "UNIT"],
    ["Drip fittings", "IRRIGATION_SUPPLIES", "PIECE"],
    ["Packing material", "OTHER", "BOX"],
  ];
  for (let n = 0; n < 5; n++)
    supplies.forEach(([itemName, category, unit], j) =>
      addStock(
        {
          _id: id(`supply:${n}:${j}`),
          farmerId: userId("FARMER", n),
          farmId: id("farm:" + n),
          cropId: null,
          itemName: marker + " " + itemName,
          category,
          unit,
          quantity: j === 0 ? 3 : 20 + j,
          lowStockThreshold: 5,
          marketplaceReservedQuantity: 0,
          status: "ACTIVE",
          notes: marker + " Test supplies",
        },
        "PURCHASE",
      ),
    );
  // One fixed reservation and one negotiable offer per farmer. Match the application's reservation rules.
  for (let n = 0; n < 5; n++) {
    for (const kind of ["FIXED", "NEGOTIABLE"]) {
      const listing = listings.find(
        (l) =>
          String(l.farmerId) === String(userId("FARMER", n)) &&
          l.pricingType === kind,
      )!;
      const buyerRole = kind === "FIXED" ? "CUSTOMER" : "FACTORY",
        buyerId = userId(buyerRole, n);
      const isNegotiable = kind === "NEGOTIABLE",
        quantity = 5,
        price = Number(listing.pricePerUnit) - (isNegotiable ? 2 : 0),
        subtotal = quantity * price,
        index = orders.length;
      if (!isNegotiable) {
        listing.availableQuantity =
          Number(listing.availableQuantity) - quantity;
        listing.reservedQuantity = Number(listing.reservedQuantity) + quantity;
      }
      orders.push({
        _id: id("order:" + index),
        orderNumber: `QA-V1-${String(index + 1).padStart(3, "0")}`,
        buyerId,
        buyerRole,
        farmerId: listing.farmerId,
        items: [
          {
            productListingId: listing._id,
            productTitle: listing.title,
            category: listing.category,
            cropName: listing.cropName,
            grade: listing.grade,
            quantity,
            unit: listing.saleUnit,
            pricePerUnit: price,
            subtotal,
          },
        ],
        deliveryAddress: {
          ...locations[n],
          recipientName: marker + " Test recipient",
          phone: "0000000000",
          addressLine1: "Fictional QA address - do not deliver",
        },
        subtotal,
        totalAmount: subtotal,
        deliveryCharge: 0,
        status: isNegotiable ? "OFFER_PENDING" : "PENDING_FARMER_CONFIRMATION",
        isNegotiable,
        negotiationHistory: isNegotiable
          ? [
              {
                actorId: buyerId,
                actorRole: buyerRole,
                action: "BUYER_OFFER",
                pricePerUnit: price,
                createdAt: at(-1),
              },
            ]
          : [],
        buyerNote: marker + " No real fulfillment or payment",
      });
    }
  }
  function community(
    kind: string,
    n: number,
    ownerRole: Role,
    applicantRole: Role,
    capacity: number,
    price: number,
    amount: number,
  ) {
    const key = kind + ":" + n,
      owner = userId(ownerRole, n),
      applicant = userId(applicantRole, n),
      title =
        marker +
        " " +
        (
          {
            PROCUREMENT: "Bulk produce demand",
            DONATION: "Produce donation",
            VISIT: "Farm visit",
            CONSULTATION: "Crop consultation",
          } as Record<string, string>
        )[kind] +
        " " +
        (n + 1);
    posts.push({
      _id: id("post:" + key),
      kind,
      title,
      description: marker + " Fictional community post for QA",
      location: locations[n].district,
      owner: String(owner),
      ownerName:
        marker +
        " " +
        String(users.find((u) => String(u._id) === String(owner))?.firstName),
      remaining: capacity - amount,
      price,
      until: at(30),
      closed: false,
    });
    bookings.push({
      _id: id("booking:" + key),
      post: id("post:" + key),
      title,
      kind,
      owner: String(owner),
      applicant: String(applicant),
      applicantName:
        marker +
        " " +
        String(
          users.find((u) => String(u._id) === String(applicant))?.firstName,
        ),
      quantity: amount,
      price,
      status: n % 2 ? "CONFIRMED" : "REQUESTED",
      messages: [
        {
          author: String(applicant),
          text: marker + " Is this available?",
          sentAt: at(-1),
        },
      ],
    });
  }
  for (let n = 0; n < 5; n++) {
    community("PROCUREMENT", n, "FACTORY", "FARMER", 500, 30, 50);
    community("DONATION", n, "FARMER", "ORGANIZATION", 80, 0, 10);
    community("VISIT", n, "FARMER", "CUSTOMER", 15, 50, 2);
  }
  if (withExperts)
    for (let n = 0; n < 3; n++)
      community("CONSULTATION", n, "EXPERT", "CUSTOMER", 10, 100, 1);
  return {
    users,
    profiles,
    identities,
    farmerProfiles,
    farms,
    crops,
    inventory,
    movements,
    listings,
    orders,
    posts,
    bookings,
    verifications,
  };
}
type Data = ReturnType<typeof makeSeedData>;
export function summarize(data: Data) {
  return {
    accounts: Object.fromEntries(
      ["FARMER", "FACTORY", "ORGANIZATION", "CUSTOMER", "EXPERT"].map(
        (role) => [role, data.users.filter((u) => u.role === role).length],
      ),
    ),
    farms: data.farms.length,
    crops: data.crops.length,
    inventory: data.inventory.length,
    inventoryMovements: data.movements.length,
    listings: data.listings.length,
    listingCategories: Object.fromEntries(
      groups.map((g) => [
        g.category,
        data.listings.filter((l) => l.category === g.category).length,
      ]),
    ),
    orders: data.orders.length,
    communityPosts: data.posts.length,
    communityRequests: data.bookings.length,
  };
}
export async function seedTestData(password: string, withExperts = false) {
  if (!mongoose.connection.db) throw Error("Connect to MongoDB first");
  if (!/^(?=.*[A-Z])(?=.*[a-z])(?=.*\d).{12,128}$/.test(password))
    throw Error(
      "Choose a test-only password of 12–128 characters including upper/lowercase letters and a number.",
    );
  const counts = summarize(makeSeedData(withExperts));
  const markerCollection = mongoose.connection.db.collection<{
    _id: string;
    withExperts: boolean;
    counts: typeof counts;
    createdAt: Date;
    records: Record<string, string[]>;
  }>("farmland_qa_seed_runs");
  const existing = await markerCollection.findOne({ _id: SEED });
  if (existing) return { created: false, counts: existing.counts };
  const hashes: string[] = [];
  for (let n = 0; n < (withExperts ? 40 : 35); n++)
    hashes.push(await hashPassword(password));
  const data = makeSeedData(withExperts, hashes);
  const batches: [Model<any, any, any, any, any, any, any>, Row[]][] = [
    [User, data.users],
    [Profile, data.profiles],
    [Identity, data.identities],
    [FarmerProfile, data.farmerProfiles],
    [Farm, data.farms],
    [Crop, data.crops],
    [Inventory, data.inventory],
    [Movement, data.movements],
    [Listing, data.listings],
    [Order, data.orders],
    [mongoose.model("CommunityPost"), data.posts],
    [mongoose.model("CommunityBooking"), data.bookings],
    [RoleVerification, data.verifications],
  ];
  await mongoose.connection.transaction(async (session) => {
    if (await markerCollection.findOne({ _id: SEED }, { session }))
      throw Error(
        "Seed was already inserted by another process; rerun dry-run.",
      );
    if (
      await User.exists({
        email: { $in: data.users.map((u) => String(u.email)) },
      }).session(session)
    )
      throw Error(
        "A QA email already exists without a seed manifest; no records were inserted.",
      );
    if (
      await Identity.exists({
        provider: AuthProvider.EMAIL_PASSWORD,
        providerSubject: { $in: data.users.map((u) => String(u.email)) },
      }).session(session)
    )
      throw Error(
        "A QA identity already exists without a seed manifest; no records were inserted.",
      );
    for (const [model, rows] of batches)
      if (rows.length) await model.insertMany(rows, { session, ordered: true });
    await markerCollection.insertOne(
      {
        _id: SEED,
        withExperts,
        counts,
        createdAt: new Date(),
        records: Object.fromEntries(
          batches.map(([model, rows]) => [
            model.collection.name,
            rows.map((r) => String(r._id)),
          ]),
        ),
      },
      { session },
    );
  });
  return { created: true, counts };
}

async function main() {
  config({
    path: fileURLToPath(new URL("../.env", import.meta.url)),
    quiet: true,
  });
  const args = process.argv.slice(2),
    apply = args.includes("--apply"),
    withExperts = args.includes("--with-experts");
  const confirm = args.includes("--confirm-db")
    ? args[args.indexOf("--confirm-db") + 1]
    : undefined;
  if (
    args.some(
      (a, i) =>
        !["--apply", "--dry-run", "--with-experts", "--confirm-db"].includes(
          a,
        ) && args[i - 1] !== "--confirm-db",
    ) ||
    (apply && args.includes("--dry-run"))
  )
    throw Error(
      "Usage: npm run seed:test -- [--dry-run | --apply --confirm-db DATABASE] [--with-experts]",
    );
  if (process.env.NODE_ENV === "production")
    throw Error(
      "Refusing to seed when NODE_ENV=production. Use a separate development/staging database.",
    );
  const uri = process.env.MONGODB_URI;
  if (!uri)
    throw Error(
      "Set MONGODB_URI in farmlands-api/.env; do not share the connection string.",
    );
  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10000,
    autoCreate: false,
    autoIndex: false,
  });
  const dbName = mongoose.connection.name;
  if (!dbName || ["admin", "local", "config", "test"].includes(dbName))
    throw Error(
      "Use an explicitly named application development/staging database in MONGODB_URI (not the default test/admin/local/config database).",
    );
  console.log("Target database:", dbName);
  console.log(JSON.stringify(summarize(makeSeedData(withExperts)), null, 2));
  if (!apply) {
    const existing = await mongoose.connection
      .db!.collection<{ _id: string }>("farmland_qa_seed_runs")
      .findOne({ _id: SEED });
    if (existing)
      console.log(
        "Seed already exists; an apply will leave current data unchanged.",
      );
    console.log(
      "Dry run: no records inserted. Use --apply --confirm-db",
      dbName,
      "after verifying this is your non-production database.",
    );
    return;
  }
  if (confirm !== dbName)
    throw Error("Database confirmation does not match; no records inserted.");
  const existing = await mongoose.connection
    .db!.collection("farmland_qa_seed_runs")
    .findOne({ _id: SEED } as any);
  if (existing) {
    console.log(
      "Seed already exists; existing test data was not changed. Manifest:",
      SEED,
    );
    return;
  }
  const password =
    process.env.FARMLAND_SEED_PASSWORD ||
    (await read({
      prompt: "Choose a test-only login password (12+ chars): ",
      silent: true,
      replace: "*",
    }));
  const result = await seedTestData(String(password), withExperts);
  console.log(
    result.created
      ? "Inserted test data successfully."
      : "Seed already exists; no changes.",
  );
  console.log(JSON.stringify(result.counts, null, 2));
  console.log(
    "Test emails: qa.farmer01–05, qa.factory01–05, qa.organization01–05, qa.customer01–20" +
      (withExperts ? ", qa.expert01–05" : "") +
      " @farmland.example.test. Use the password you entered.",
  );
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  main()
    .catch((error) => {
      console.error(
        error instanceof Error &&
          !/MongoServer|MongoNetwork|MongoParse|MongooseServerSelection/.test(
            error.name,
          )
          ? error.message
          : "MongoDB operation failed; check access, replica set and database configuration. No credentials are printed.",
      );
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
}
