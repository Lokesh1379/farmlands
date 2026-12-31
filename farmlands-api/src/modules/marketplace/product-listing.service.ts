import mongoose, { Types } from "mongoose";

import User from "../users/user.model.js";
import Farm from "../farms/farm.model.js";
import { FarmStatus } from "../farms/farm.types.js";

import Crop from "../crops/crop.model.js";
import { CropStatus } from "../crops/crop.types.js";

import Inventory from "../inventory/inventory.model.js";
import {
  InventoryCategory,
  InventoryStatus,
  InventoryUnit,
} from "../inventory/inventory.types.js";

import ProductListing from "./product-listing.model.js";

import {
  ProductListingStatus,
  ProductPricingType,
  ProductSaleUnit,
  type IProductListing,
  type CreateProductListingInput,
  type UpdateProductListingInput,
} from "./product-listing.types.js";

// --------------------------------------------------
// Errors and context
// --------------------------------------------------

export class ProductListingServiceError extends Error {
  constructor(
    message: string,
    public readonly code: string,
  ) {
    super(message);
    this.name = "ProductListingServiceError";
  }
}

export interface ProductListingServiceContext {
  userId: Types.ObjectId;
  role: string;
}

interface ListingPagination {
  page?: number;
  limit?: number;
  status?: ProductListingStatus;
}

// --------------------------------------------------
// Helpers
// --------------------------------------------------

function toDate(value: string | null | undefined): Date | null {
  if (value === undefined || value === null) return null;

  return new Date(`${value}T00:00:00.000Z`);
}

function getRemainingQuantity(listing: IProductListing): number {
  return listing.availableQuantity + listing.reservedQuantity;
}

async function validateFarmer(
  context: ProductListingServiceContext,
): Promise<void> {
  if (context.role !== "FARMER") {
    throw new ProductListingServiceError(
      "Only farmers can manage product listings",
      "FARMER_ACCESS_REQUIRED",
    );
  }

  const user = await User.findById(context.userId).select("role status").lean();

  if (!user) {
    throw new ProductListingServiceError("User not found", "USER_NOT_FOUND");
  }

  if (user.role !== "FARMER") {
    throw new ProductListingServiceError(
      "Only farmers can manage product listings",
      "FARMER_ACCESS_REQUIRED",
    );
  }

  if (user.status !== "ACTIVE") {
    throw new ProductListingServiceError(
      "Your account is not active",
      "ACCOUNT_NOT_ACTIVE",
    );
  }
}

// --------------------------------------------------
// Measurement unit conversion
// --------------------------------------------------

const MASS_FACTORS: Partial<Record<InventoryUnit, number>> = {
  [InventoryUnit.KILOGRAM]: 1,
  [InventoryUnit.GRAM]: 0.001,
  [InventoryUnit.QUINTAL]: 100,
  [InventoryUnit.TONNE]: 1000,
};

const SALE_MASS_FACTORS: Partial<Record<ProductSaleUnit, number>> = {
  [ProductSaleUnit.KILOGRAM]: 1,
  [ProductSaleUnit.GRAM]: 0.001,
  [ProductSaleUnit.QUINTAL]: 100,
  [ProductSaleUnit.TONNE]: 1000,
};

function normalizeQuantity(quantity: number): number {
  return Math.round(quantity * 1_000_000) / 1_000_000;
}

function incompatibleUnits(
  inventoryUnit: InventoryUnit,
  saleUnit: ProductSaleUnit,
): never {
  throw new ProductListingServiceError(
    `Inventory unit ${inventoryUnit} cannot be converted to ${saleUnit}`,
    "INCOMPATIBLE_SALE_UNIT",
  );
}

/**
 * Convert physical inventory quantity into the listing's sale unit.
 */
function convertInventoryQuantity(
  quantity: number,
  inventoryUnit: InventoryUnit,
  saleUnit: ProductSaleUnit,
): number {
  const inventoryMassFactor = MASS_FACTORS[inventoryUnit];
  const saleMassFactor = SALE_MASS_FACTORS[saleUnit];

  // Mass conversions
  if (inventoryMassFactor !== undefined && saleMassFactor !== undefined) {
    return normalizeQuantity((quantity * inventoryMassFactor) / saleMassFactor);
  }

  // Volume conversions
  if (
    inventoryUnit === InventoryUnit.LITRE &&
    saleUnit === ProductSaleUnit.LITRE
  ) {
    return normalizeQuantity(quantity);
  }

  if (
    inventoryUnit === InventoryUnit.MILLILITRE &&
    saleUnit === ProductSaleUnit.LITRE
  ) {
    return normalizeQuantity(quantity / 1000);
  }

  // Count conversions
  if (
    (inventoryUnit === InventoryUnit.PIECE ||
      inventoryUnit === InventoryUnit.UNIT) &&
    saleUnit === ProductSaleUnit.PIECE
  ) {
    return normalizeQuantity(quantity);
  }

  if (
    (inventoryUnit === InventoryUnit.PIECE ||
      inventoryUnit === InventoryUnit.UNIT) &&
    saleUnit === ProductSaleUnit.DOZEN
  ) {
    return normalizeQuantity(quantity / 12);
  }

  // Package conversions must match exactly
  if (inventoryUnit === InventoryUnit.BAG && saleUnit === ProductSaleUnit.BAG) {
    return normalizeQuantity(quantity);
  }

  if (
    inventoryUnit === InventoryUnit.CRATE &&
    saleUnit === ProductSaleUnit.CRATE
  ) {
    return normalizeQuantity(quantity);
  }

  return incompatibleUnits(inventoryUnit, saleUnit);
}

/**
 * Convert listing quantity into the physical inventory unit.
 * Used when reserving and releasing stock.
 */
function convertSaleQuantityToInventoryUnit(
  quantity: number,
  saleUnit: ProductSaleUnit,
  inventoryUnit: InventoryUnit,
): number {
  const saleMassFactor = SALE_MASS_FACTORS[saleUnit];
  const inventoryMassFactor = MASS_FACTORS[inventoryUnit];

  // Mass conversions
  if (saleMassFactor !== undefined && inventoryMassFactor !== undefined) {
    return normalizeQuantity((quantity * saleMassFactor) / inventoryMassFactor);
  }

  // Volume conversions
  if (
    saleUnit === ProductSaleUnit.LITRE &&
    inventoryUnit === InventoryUnit.LITRE
  ) {
    return normalizeQuantity(quantity);
  }

  if (
    saleUnit === ProductSaleUnit.LITRE &&
    inventoryUnit === InventoryUnit.MILLILITRE
  ) {
    return normalizeQuantity(quantity * 1000);
  }

  // Count conversions
  if (
    saleUnit === ProductSaleUnit.PIECE &&
    (inventoryUnit === InventoryUnit.PIECE ||
      inventoryUnit === InventoryUnit.UNIT)
  ) {
    return normalizeQuantity(quantity);
  }

  if (
    saleUnit === ProductSaleUnit.DOZEN &&
    (inventoryUnit === InventoryUnit.PIECE ||
      inventoryUnit === InventoryUnit.UNIT)
  ) {
    return normalizeQuantity(quantity * 12);
  }

  // Package conversions must match exactly
  if (saleUnit === ProductSaleUnit.BAG && inventoryUnit === InventoryUnit.BAG) {
    return normalizeQuantity(quantity);
  }

  if (
    saleUnit === ProductSaleUnit.CRATE &&
    inventoryUnit === InventoryUnit.CRATE
  ) {
    return normalizeQuantity(quantity);
  }

  return incompatibleUnits(inventoryUnit, saleUnit);
}

// --------------------------------------------------
// Validate inventory and crop references
// --------------------------------------------------

async function getValidatedInventory(
  inventoryId: Types.ObjectId,
  farmerId: Types.ObjectId,
  session?: mongoose.ClientSession,
) {
  let query = Inventory.findOne({
    _id: inventoryId,
    farmerId,
    status: InventoryStatus.ACTIVE,
    category: InventoryCategory.HARVESTED_PRODUCE,
  });

  if (session) {
    query = query.session(session);
  }

  const inventory = await query;

  if (!inventory) {
    throw new ProductListingServiceError(
      "Active harvested produce inventory was not found",
      "PRODUCE_INVENTORY_NOT_FOUND",
    );
  }

  if (!inventory.farmId || !inventory.cropId) {
    throw new ProductListingServiceError(
      "Harvested produce must be linked to a farm and crop",
      "PRODUCE_REFERENCE_REQUIRED",
    );
  }

  const [farm, crop] = await Promise.all([
    Farm.findOne({
      _id: inventory.farmId,
      farmerId,
      status: FarmStatus.ACTIVE,
    })
      .session(session ?? null)
      .lean(),

    Crop.findOne({
      _id: inventory.cropId,
      farmId: inventory.farmId,
      farmerId,
      status: CropStatus.HARVESTED,
    })
      .session(session ?? null)
      .lean(),
  ]);

  if (!farm) {
    throw new ProductListingServiceError(
      "The linked farm is not active or does not belong to you",
      "FARM_NOT_FOUND",
    );
  }

  if (!crop) {
    throw new ProductListingServiceError(
      "The linked crop is not harvested or does not belong to this farm",
      "CROP_NOT_HARVESTED",
    );
  }

  return { inventory, farm, crop };
}

// --------------------------------------------------
// Create draft listing
// --------------------------------------------------

export async function createProductListing(
  input: CreateProductListingInput,
  context: ProductListingServiceContext,
): Promise<IProductListing> {
  await validateFarmer(context);

  const session = await mongoose.startSession();

  try {
    let result: IProductListing | null = null;

    await session.withTransaction(async () => {
      const { inventory, farm, crop } = await getValidatedInventory(
        new Types.ObjectId(input.inventoryId),
        context.userId,
        session,
      );

      // Request quantity is already expressed in saleUnit.
      const listingQuantity = input.listingQuantity;

      // Convert physical inventory into the selected sale unit.
      const physicalStock = convertInventoryQuantity(
        inventory.quantity,
        inventory.unit,
        input.saleUnit,
      );

      if (listingQuantity > physicalStock) {
        throw new ProductListingServiceError(
          "Listing quantity exceeds available physical inventory",
          "INSUFFICIENT_INVENTORY",
        );
      }

      if (input.minimumOrderQuantity > listingQuantity) {
        throw new ProductListingServiceError(
          "Minimum order quantity exceeds listing quantity",
          "INVALID_MINIMUM_ORDER",
        );
      }

      const [listing] = await ProductListing.create(
        [
          {
            farmerId: context.userId,
            farmId: farm._id,
            cropId: crop._id,
            inventoryId: inventory._id,

            title: input.title,
            description: input.description ?? null,

            category: crop.category,
            cropName: crop.cropName,
            variety: crop.variety ?? null,

            grade: input.grade,

            availableQuantity: listingQuantity,
            reservedQuantity: 0,
            soldQuantity: 0,

            saleUnit: input.saleUnit,

            pricingType: input.pricingType,
            pricePerUnit: input.pricePerUnit,
            minimumOrderQuantity: input.minimumOrderQuantity,
            bulkPricing: input.bulkPricing,

            buyerType: input.buyerType,

            harvestDate:
              toDate(input.harvestDate) ?? crop.actualHarvestDate ?? null,

            expiryDate: toDate(input.expiryDate),

            images: input.images.map((image) => ({
              url: image.url,
              publicId: image.publicId ?? null,
              alt: image.alt ?? null,
              displayOrder: image.displayOrder,
            })),

            status: ProductListingStatus.DRAFT,
          },
        ],
        { session },
      );

      result = listing.toObject() as IProductListing;
    });

    if (!result) {
      throw new ProductListingServiceError(
        "Failed to create product listing",
        "LISTING_CREATION_FAILED",
      );
    }

    return result;
  } finally {
    await session.endSession();
  }
}

// --------------------------------------------------
// Activate listing and reserve stock
// --------------------------------------------------

export async function activateProductListing(
  listingId: Types.ObjectId,
  context: ProductListingServiceContext,
): Promise<IProductListing> {
  await validateFarmer(context);

  const session = await mongoose.startSession();

  try {
    let result: IProductListing | null = null;

    await session.withTransaction(async () => {
      const listing = await ProductListing.findOne({
        _id: listingId,
        farmerId: context.userId,
      }).session(session);

      if (!listing) {
        throw new ProductListingServiceError(
          "Product listing not found",
          "LISTING_NOT_FOUND",
        );
      }

      if (
        listing.status !== ProductListingStatus.DRAFT &&
        listing.status !== ProductListingStatus.PAUSED
      ) {
        throw new ProductListingServiceError(
          "Only draft or paused listings can be activated",
          "INVALID_LISTING_STATUS",
        );
      }

      const { inventory } = await getValidatedInventory(
        listing.inventoryId,
        context.userId,
        session,
      );

      const remainingQuantity = getRemainingQuantity(
        listing.toObject() as IProductListing,
      );

      if (remainingQuantity <= 0) {
        throw new ProductListingServiceError(
          "This listing has no remaining stock",
          "LISTING_OUT_OF_STOCK",
        );
      }

      // A draft has not reserved inventory yet.
      // A paused listing already has its reservation.
      if (listing.status === ProductListingStatus.DRAFT) {
        const reservationInInventoryUnit = convertSaleQuantityToInventoryUnit(
          remainingQuantity,
          listing.saleUnit,
          inventory.unit,
        );

        const updatedInventory = await Inventory.findOneAndUpdate(
          {
            _id: inventory._id,
            farmerId: context.userId,
            status: InventoryStatus.ACTIVE,
            $expr: {
              $gte: [
                {
                  $subtract: [
                    "$quantity",
                    { $ifNull: ["$marketplaceReservedQuantity", 0] },
                  ],
                },
                reservationInInventoryUnit,
              ],
            },
          },
          {
            $inc: {
              marketplaceReservedQuantity: reservationInInventoryUnit,
            },
          },
          {
            returnDocument: "after",
            session,
          },
        );

        if (!updatedInventory) {
          throw new ProductListingServiceError(
            "Insufficient unreserved inventory to activate this listing",
            "INSUFFICIENT_UNRESERVED_STOCK",
          );
        }
      }

      listing.status = ProductListingStatus.ACTIVE;

      await listing.save({ session });

      result = listing.toObject() as IProductListing;
    });

    if (!result) {
      throw new ProductListingServiceError(
        "Failed to activate listing",
        "LISTING_ACTIVATION_FAILED",
      );
    }

    return result;
  } finally {
    await session.endSession();
  }
}

// --------------------------------------------------
// Pause listing
// --------------------------------------------------

export async function pauseProductListing(
  listingId: Types.ObjectId,
  context: ProductListingServiceContext,
): Promise<IProductListing> {
  await validateFarmer(context);

  const listing = await ProductListing.findOne({
    _id: listingId,
    farmerId: context.userId,
  });

  if (!listing) {
    throw new ProductListingServiceError(
      "Product listing not found",
      "LISTING_NOT_FOUND",
    );
  }

  if (listing.status !== ProductListingStatus.ACTIVE) {
    throw new ProductListingServiceError(
      "Only active listings can be paused",
      "INVALID_LISTING_STATUS",
    );
  }

  // Reservation is intentionally retained.
  listing.status = ProductListingStatus.PAUSED;

  await listing.save();

  return listing.toObject() as IProductListing;
}

// --------------------------------------------------
// Update listing
// --------------------------------------------------

export async function updateProductListing(
  listingId: Types.ObjectId,
  input: UpdateProductListingInput,
  context: ProductListingServiceContext,
): Promise<IProductListing> {
  await validateFarmer(context);

  const session = await mongoose.startSession();

  try {
    let result: IProductListing | null = null;

    await session.withTransaction(async () => {
      const listing = await ProductListing.findOne({
        _id: listingId,
        farmerId: context.userId,
      }).session(session);

      if (!listing) {
        throw new ProductListingServiceError(
          "Product listing not found",
          "LISTING_NOT_FOUND",
        );
      }

      if (
        listing.status === ProductListingStatus.ARCHIVED ||
        listing.status === ProductListingStatus.SOLD_OUT
      ) {
        throw new ProductListingServiceError(
          "Archived or sold-out listings cannot be updated",
          "LISTING_NOT_EDITABLE",
        );
      }

      const nextPricingType = input.pricingType ?? listing.pricingType;
      const nextBulkPricing = input.bulkPricing ?? listing.bulkPricing;

      const nextMinimumOrder =
        input.minimumOrderQuantity ?? listing.minimumOrderQuantity;

      const remainingQuantity = getRemainingQuantity(
        listing.toObject() as IProductListing,
      );

      // Validate the resulting pricing configuration.
      if (
        nextPricingType === ProductPricingType.BULK &&
        nextBulkPricing.length === 0
      ) {
        throw new ProductListingServiceError(
          "Bulk pricing tiers are required for bulk pricing",
          "BULK_PRICING_REQUIRED",
        );
      }

      if (
        nextPricingType !== ProductPricingType.BULK &&
        nextBulkPricing.length > 0
      ) {
        throw new ProductListingServiceError(
          "Bulk pricing tiers are only allowed for bulk pricing",
          "INVALID_BULK_PRICING",
        );
      }

      if (nextMinimumOrder > remainingQuantity) {
        throw new ProductListingServiceError(
          "Minimum order quantity exceeds remaining listing stock",
          "INVALID_MINIMUM_ORDER",
        );
      }

      const seenQuantities = new Set<number>();

      for (const tier of nextBulkPricing) {
        if (seenQuantities.has(tier.minimumQuantity)) {
          throw new ProductListingServiceError(
            "Bulk pricing quantities must be unique",
            "DUPLICATE_BULK_TIER",
          );
        }

        seenQuantities.add(tier.minimumQuantity);

        if (tier.minimumQuantity > remainingQuantity) {
          throw new ProductListingServiceError(
            "Bulk pricing quantity exceeds remaining listing stock",
            "INVALID_BULK_TIER",
          );
        }
      }

      const nextHarvestDate =
        input.harvestDate !== undefined
          ? toDate(input.harvestDate)
          : listing.harvestDate;

      const nextExpiryDate =
        input.expiryDate !== undefined
          ? toDate(input.expiryDate)
          : listing.expiryDate;

      if (
        nextHarvestDate &&
        nextExpiryDate &&
        nextExpiryDate < nextHarvestDate
      ) {
        throw new ProductListingServiceError(
          "Expiry date cannot be before harvest date",
          "INVALID_EXPIRY_DATE",
        );
      }

      if (
        input.saleUnit !== undefined &&
        input.saleUnit !== listing.saleUnit &&
        remainingQuantity > 0
      ) {
        throw new ProductListingServiceError(
          "Sale unit cannot be changed while listing stock is reserved",
          "SALE_UNIT_RESERVED",
        );
      }

      if (input.title !== undefined) {
        listing.title = input.title;
      }

      if (input.description !== undefined) {
        listing.description = input.description;
      }

      if (input.grade !== undefined) {
        listing.grade = input.grade;
      }

      if (input.saleUnit !== undefined) {
        listing.saleUnit = input.saleUnit;
      }

      if (input.pricingType !== undefined) {
        listing.pricingType = input.pricingType;
      }

      if (input.pricePerUnit !== undefined) {
        listing.pricePerUnit = input.pricePerUnit;
      }

      if (input.minimumOrderQuantity !== undefined) {
        listing.minimumOrderQuantity = input.minimumOrderQuantity;
      }

      if (input.bulkPricing !== undefined) {
        listing.bulkPricing = input.bulkPricing;
      }

      if (input.buyerType !== undefined) {
        listing.buyerType = input.buyerType;
      }

      if (input.harvestDate !== undefined) {
        listing.harvestDate = nextHarvestDate;
      }

      if (input.expiryDate !== undefined) {
        listing.expiryDate = nextExpiryDate;
      }

      if (input.images !== undefined) {
        listing.images = input.images.map((image) => ({
          url: image.url,
          publicId: image.publicId ?? null,
          alt: image.alt ?? null,
          displayOrder: image.displayOrder,
        }));
      }

      await listing.save({ session });

      result = listing.toObject() as IProductListing;
    });

    if (!result) {
      throw new ProductListingServiceError(
        "Failed to update product listing",
        "LISTING_UPDATE_FAILED",
      );
    }

    return result;
  } finally {
    await session.endSession();
  }
}

// --------------------------------------------------
// Archive listing and release remaining stock
// --------------------------------------------------

export async function archiveProductListing(
  listingId: Types.ObjectId,
  context: ProductListingServiceContext,
): Promise<IProductListing> {
  await validateFarmer(context);

  const session = await mongoose.startSession();

  try {
    let result: IProductListing | null = null;

    await session.withTransaction(async () => {
      const listing = await ProductListing.findOne({
        _id: listingId,
        farmerId: context.userId,
      }).session(session);

      if (!listing) {
        throw new ProductListingServiceError(
          "Product listing not found",
          "LISTING_NOT_FOUND",
        );
      }

      if (listing.reservedQuantity > 0) {
        throw new ProductListingServiceError(
          "Resolve existing order reservations before archiving this listing",
          "LISTING_HAS_RESERVATIONS",
        );
      }

      if (listing.status === ProductListingStatus.ARCHIVED) {
        throw new ProductListingServiceError(
          "Listing is already archived",
          "LISTING_ALREADY_ARCHIVED",
        );
      }

      if (
        listing.status === ProductListingStatus.ACTIVE ||
        listing.status === ProductListingStatus.PAUSED
      ) {
        const remainingQuantity = getRemainingQuantity(
          listing.toObject() as IProductListing,
        );

        if (remainingQuantity > 0) {
          const inventory = await Inventory.findOne({
            _id: listing.inventoryId,
            farmerId: context.userId,
          }).session(session);

          if (!inventory) {
            throw new ProductListingServiceError(
              "Linked inventory was not found",
              "PRODUCE_INVENTORY_NOT_FOUND",
            );
          }

          const reservationInInventoryUnit = convertSaleQuantityToInventoryUnit(
            remainingQuantity,
            listing.saleUnit,
            inventory.unit,
          );

          const updatedInventory = await Inventory.findOneAndUpdate(
            {
              _id: inventory._id,
              farmerId: context.userId,
              marketplaceReservedQuantity: {
                $gte: reservationInInventoryUnit,
              },
            },
            {
              $inc: {
                marketplaceReservedQuantity: -reservationInInventoryUnit,
              },
            },
            {
              returnDocument: "after",
              session,
            },
          );

          if (!updatedInventory) {
            throw new ProductListingServiceError(
              "Unable to release the inventory reservation",
              "RESERVATION_RELEASE_FAILED",
            );
          }
        }
      }

      listing.status = ProductListingStatus.ARCHIVED;

      await listing.save({ session });

      result = listing.toObject() as IProductListing;
    });

    if (!result) {
      throw new ProductListingServiceError(
        "Failed to archive listing",
        "LISTING_ARCHIVE_FAILED",
      );
    }

    return result;
  } finally {
    await session.endSession();
  }
}

// --------------------------------------------------
// Get listing by ID
// --------------------------------------------------

export async function getMyProductListingById(
  listingId: Types.ObjectId,
  context: ProductListingServiceContext,
): Promise<IProductListing> {
  await validateFarmer(context);

  const listing = await ProductListing.findOne({
    _id: listingId,
    farmerId: context.userId,
  }).lean();

  if (!listing) {
    throw new ProductListingServiceError(
      "Product listing not found",
      "LISTING_NOT_FOUND",
    );
  }

  return listing as IProductListing;
}

// --------------------------------------------------
// Get farmer's listings
// --------------------------------------------------

export async function getMyProductListings(
  context: ProductListingServiceContext,
  filters: ListingPagination = {},
) {
  await validateFarmer(context);

  const page = Math.max(1, filters.page ?? 1);
  const limit = Math.min(100, Math.max(1, filters.limit ?? 20));

  const query: {
    farmerId: Types.ObjectId;
    status?: ProductListingStatus;
  } = {
    farmerId: context.userId,
  };

  if (filters.status) {
    query.status = filters.status;
  }

  const [items, total] = await Promise.all([
    ProductListing.find(query)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),

    ProductListing.countDocuments(query),
  ]);

  return {
    items: items as IProductListing[],
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      hasNextPage: page * limit < total,
      hasPreviousPage: page > 1,
    },
  };
}
