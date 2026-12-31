import mongoose, { Types } from "mongoose";
import { z } from "zod";

import User from "../users/user.model.js";
import Farm from "../farms/farm.model.js";
import { FarmStatus } from "../farms/farm.types.js";

import Crop from "../crops/crop.model.js";
import { CropStatus, CropCategory } from "../crops/crop.types.js";

import Inventory from "./inventory.model.js";
import InventoryTransaction from "./inventory-transaction.model.js";

import {
  InventoryCategory,
  InventoryStatus,
  type IInventory,
  type CreateInventoryInput,
  type UpdateInventoryInput,
} from "./inventory.types.js";

import {
  InventoryTransactionType,
  InventoryReferenceType,
  IInventoryTransaction,
} from "./inventory-transaction.types.js";

// --------------------------------------------------
// Errors and context
// --------------------------------------------------

export class InventoryServiceError extends Error {
  constructor(
    message: string,
    public readonly code: string,
  ) {
    super(message);
    this.name = "InventoryServiceError";
  }
}

export interface InventoryServiceContext {
  userId: Types.ObjectId;
  role: string;
}

// --------------------------------------------------
// Stock movement validation
// --------------------------------------------------

export const stockMovementSchema = z
  .object({
    transactionType: z.nativeEnum(InventoryTransactionType),

    quantity: z.number().positive().max(100000000),

    adjustmentDirection: z.enum(["INCREASE", "DECREASE"]).optional(),

    referenceType: z.nativeEnum(InventoryReferenceType).nullable().optional(),

    referenceId: z
      .string()
      .regex(/^[a-f\d]{24}$/i, "Invalid reference ID")
      .nullable()
      .optional(),

    unitCost: z.number().min(0).max(100000000).nullable().optional(),

    notes: z.string().trim().max(1000).nullable().optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (
      data.transactionType === InventoryTransactionType.ADJUSTMENT &&
      !data.adjustmentDirection
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Adjustment direction is required",
        path: ["adjustmentDirection"],
      });
    }

    if (
      data.transactionType !== InventoryTransactionType.ADJUSTMENT &&
      data.adjustmentDirection !== undefined
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Adjustment direction is only valid for adjustments",
        path: ["adjustmentDirection"],
      });
    }
  });

export type StockMovementInput = z.infer<typeof stockMovementSchema>;

// --------------------------------------------------
// Helpers
// --------------------------------------------------

function toDate(value: string | null | undefined): Date | null {
  if (value === undefined || value === null) return null;

  return new Date(`${value}T00:00:00.000Z`);
}

async function validateFarmer(context: InventoryServiceContext): Promise<void> {
  if (context.role !== "FARMER") {
    throw new InventoryServiceError(
      "Only farmers can manage inventory",
      "FARMER_ACCESS_REQUIRED",
    );
  }

  const user = await User.findById(context.userId).select("role status").lean();

  if (!user) {
    throw new InventoryServiceError("User not found", "USER_NOT_FOUND");
  }

  if (user.role !== "FARMER") {
    throw new InventoryServiceError(
      "Only farmers can manage inventory",
      "FARMER_ACCESS_REQUIRED",
    );
  }

  if (user.status !== "ACTIVE") {
    throw new InventoryServiceError(
      "Your account is not active",
      "ACCOUNT_NOT_ACTIVE",
    );
  }
}

async function validateFarmOwnership(
  farmId: Types.ObjectId,
  farmerId: Types.ObjectId,
): Promise<void> {
  const farm = await Farm.findOne({
    _id: farmId,
    farmerId,
  })
    .select("status")
    .lean();

  if (!farm) {
    throw new InventoryServiceError("Farm not found", "FARM_NOT_FOUND");
  }

  if (farm.status !== FarmStatus.ACTIVE) {
    throw new InventoryServiceError(
      "Inventory cannot be managed under an inactive farm",
      "FARM_INACTIVE",
    );
  }
}

async function validateCropOwnership(
  cropId: Types.ObjectId,
  farmId: Types.ObjectId,
  farmerId: Types.ObjectId,
): Promise<void> {
  const crop = await Crop.findOne({
    _id: cropId,
    farmId,
    farmerId,
  })
    .select("status category")
    .lean();

  if (!crop) {
    throw new InventoryServiceError(
      "Crop not found under the selected farm",
      "CROP_NOT_FOUND",
    );
  }

  if (
    crop.status === CropStatus.CANCELLED ||
    crop.status !== CropStatus.HARVESTED
  ) {
    throw new InventoryServiceError(
      "Only harvested crops can be linked to produce inventory",
      "CROP_NOT_HARVESTED",
    );
  }
}

async function validateInventoryReferences(
  input: {
    farmId?: string | null;
    cropId?: string | null;
    category: InventoryCategory;
  },
  farmerId: Types.ObjectId,
): Promise<void> {
  const farmId = input.farmId ? new Types.ObjectId(input.farmId) : null;

  const cropId = input.cropId ? new Types.ObjectId(input.cropId) : null;

  if (farmId) {
    await validateFarmOwnership(farmId, farmerId);
  }

  if (input.category === InventoryCategory.HARVESTED_PRODUCE) {
    if (!farmId || !cropId) {
      throw new InventoryServiceError(
        "Harvested produce must be linked to a farm and crop",
        "PRODUCE_REFERENCE_REQUIRED",
      );
    }

    await validateCropOwnership(cropId, farmId, farmerId);
  } else if (cropId) {
    throw new InventoryServiceError(
      "Only harvested produce can be linked to a crop",
      "INVALID_CROP_REFERENCE",
    );
  }
}

function getStockDirection(input: StockMovementInput): 1 | -1 {
  switch (input.transactionType) {
    case InventoryTransactionType.PURCHASE:
    case InventoryTransactionType.HARVEST:
    case InventoryTransactionType.TRANSFER_IN:
      return 1;

    case InventoryTransactionType.CONSUMPTION:
    case InventoryTransactionType.SALE:
    case InventoryTransactionType.TRANSFER_OUT:
    case InventoryTransactionType.WASTAGE:
      return -1;

    case InventoryTransactionType.ADJUSTMENT:
      return input.adjustmentDirection === "INCREASE" ? 1 : -1;

    default:
      throw new InventoryServiceError(
        "Unsupported stock movement",
        "INVALID_TRANSACTION_TYPE",
      );
  }
}

// --------------------------------------------------
// Create inventory
// --------------------------------------------------

export async function createInventory(
  input: CreateInventoryInput,
  context: InventoryServiceContext,
): Promise<IInventory> {
  await validateFarmer(context);

  await validateInventoryReferences(input, context.userId);

  const session = await mongoose.startSession();

  try {
    let createdInventory: IInventory | null = null;

    await session.withTransaction(async () => {
      const [inventory] = await Inventory.create(
        [
          {
            farmerId: context.userId,
            farmId: input.farmId ? new Types.ObjectId(input.farmId) : null,
            cropId: input.cropId ? new Types.ObjectId(input.cropId) : null,
            itemName: input.itemName,
            category: input.category,
            quantity: input.quantity,
            unit: input.unit,
            lowStockThreshold: input.lowStockThreshold ?? 0,
            supplierName: input.supplierName ?? null,
            purchaseDate: toDate(input.purchaseDate),
            unitCost: input.unitCost ?? null,
            expiryDate: toDate(input.expiryDate),
            notes: input.notes ?? null,
            status: InventoryStatus.ACTIVE,
          },
        ],
        { session },
      );

      await InventoryTransaction.create(
        [
          {
            inventoryId: inventory._id,
            farmerId: context.userId,
            transactionType:
              input.category === InventoryCategory.HARVESTED_PRODUCE
                ? InventoryTransactionType.HARVEST
                : InventoryTransactionType.ADJUSTMENT,
            quantity: input.quantity,
            previousQuantity: 0,
            newQuantity: input.quantity,
            referenceType:
              input.category === InventoryCategory.HARVESTED_PRODUCE
                ? InventoryReferenceType.CROP
                : InventoryReferenceType.MANUAL,
            referenceId: input.cropId ? new Types.ObjectId(input.cropId) : null,
            unitCost: input.unitCost ?? null,
            notes: "Opening stock balance",
          },
        ],
        { session },
      );

      createdInventory = inventory.toObject() as IInventory;
    });

    if (!createdInventory) {
      throw new InventoryServiceError(
        "Failed to create inventory",
        "INVENTORY_CREATION_FAILED",
      );
    }

    return createdInventory;
  } finally {
    await session.endSession();
  }
}

// --------------------------------------------------
// Get inventory
// --------------------------------------------------

export async function getMyInventory(
  context: InventoryServiceContext,
  farmId?: Types.ObjectId,
): Promise<IInventory[]> {
  await validateFarmer(context);

  if (farmId) {
    await validateFarmOwnership(farmId, context.userId);
  }

  const query: {
    farmerId: Types.ObjectId;
    status: InventoryStatus;
    farmId?: Types.ObjectId | null;
  } = {
    farmerId: context.userId,
    status: InventoryStatus.ACTIVE,
  };

  if (farmId) {
    query.farmId = farmId;
  }

  const inventory = await Inventory.find(query).sort({ createdAt: -1 }).lean();

  return inventory as IInventory[];
}

export async function getInventoryById(
  inventoryId: Types.ObjectId,
  context: InventoryServiceContext,
): Promise<IInventory> {
  await validateFarmer(context);

  const inventory = await Inventory.findOne({
    _id: inventoryId,
    farmerId: context.userId,
  }).lean();

  if (!inventory) {
    throw new InventoryServiceError(
      "Inventory item not found",
      "INVENTORY_NOT_FOUND",
    );
  }

  return inventory as IInventory;
}

// --------------------------------------------------
// Update inventory details
// --------------------------------------------------

export async function updateInventory(
  inventoryId: Types.ObjectId,
  input: UpdateInventoryInput,
  context: InventoryServiceContext,
): Promise<IInventory> {
  await validateFarmer(context);

  // Quantity must only change through stock transactions.
  if (input.quantity !== undefined) {
    throw new InventoryServiceError(
      "Use the stock movement operation to change inventory quantity",
      "STOCK_MOVEMENT_REQUIRED",
    );
  }

  const inventory = await Inventory.findOne({
    _id: inventoryId,
    farmerId: context.userId,
  });

  if (!inventory) {
    throw new InventoryServiceError(
      "Inventory item not found",
      "INVENTORY_NOT_FOUND",
    );
  }

  if (inventory.status === InventoryStatus.ARCHIVED) {
    throw new InventoryServiceError(
      "Archived inventory cannot be updated",
      "INVENTORY_ARCHIVED",
    );
  }

  if (input.category !== undefined && input.category !== inventory.category) {
    throw new InventoryServiceError(
      "Inventory category cannot be changed after creation",
      "CATEGORY_CHANGE_NOT_ALLOWED",
    );
  }

  if (input.itemName !== undefined) {
    inventory.itemName = input.itemName;
  }

  if (
    input.unit !== undefined &&
    input.unit !== inventory.unit &&
    (inventory.marketplaceReservedQuantity ?? 0) > 0
  ) {
    throw new InventoryServiceError(
      "Cannot change the unit while inventory is reserved for marketplace listings",
      "INVENTORY_UNIT_RESERVED",
    );
  }

  if (input.lowStockThreshold !== undefined) {
    inventory.lowStockThreshold = input.lowStockThreshold;
  }

  if (input.supplierName !== undefined) {
    inventory.supplierName = input.supplierName;
  }

  if (input.purchaseDate !== undefined) {
    inventory.purchaseDate = toDate(input.purchaseDate);
  }

  if (input.unitCost !== undefined) {
    inventory.unitCost = input.unitCost;
  }

  if (input.expiryDate !== undefined) {
    inventory.expiryDate = toDate(input.expiryDate);
  }

  if (input.notes !== undefined) {
    inventory.notes = input.notes;
  }

  await inventory.save();

  return inventory.toObject() as IInventory;
}

// --------------------------------------------------
// Record stock movement
// --------------------------------------------------

export async function recordStockMovement(
  inventoryId: Types.ObjectId,
  input: StockMovementInput,
  context: InventoryServiceContext,
): Promise<{
  inventory: IInventory;
  transaction: IInventoryTransaction;
}> {
  await validateFarmer(context);

  const session = await mongoose.startSession();

  try {
    return await session.withTransaction(async () => {
      const inventory = await Inventory.findOne({
        _id: inventoryId,
        farmerId: context.userId,
        status: InventoryStatus.ACTIVE,
      }).session(session);

      if (!inventory) {
        throw new InventoryServiceError(
          "Active inventory item not found",
          "INVENTORY_NOT_FOUND",
        );
      }

      const direction = getStockDirection(input);

      const previousQuantity = inventory.quantity;
      const newQuantity = previousQuantity + input.quantity * direction;

      const availableForMovement =
        previousQuantity - (inventory.marketplaceReservedQuantity ?? 0);

      if (direction === -1 && input.quantity > availableForMovement) {
        throw new InventoryServiceError(
          "This stock is reserved for marketplace listings and cannot be consumed",
          "STOCK_RESERVED_FOR_MARKETPLACE",
        );
      }

      if (newQuantity < 0) {
        throw new InventoryServiceError(
          "Insufficient stock for this operation",
          "INSUFFICIENT_STOCK",
        );
      }

      inventory.quantity = newQuantity;

      await inventory.save({ session });

      const [transaction] = await InventoryTransaction.create(
        [
          {
            inventoryId: inventory._id,
            farmerId: context.userId,
            transactionType: input.transactionType,
            quantity: input.quantity,
            previousQuantity,
            newQuantity,
            referenceType: input.referenceType ?? null,
            referenceId: input.referenceId
              ? new Types.ObjectId(input.referenceId)
              : null,
            unitCost: input.unitCost ?? null,
            notes: input.notes ?? null,
          },
        ],
        { session },
      );
      return {
        inventory: inventory.toObject() as IInventory,
        transaction: transaction.toObject() as IInventoryTransaction,
      };
    });
  } finally {
    await session.endSession();
  }
}

// --------------------------------------------------
// Inventory transaction history
// --------------------------------------------------

export async function getInventoryTransactions(
  inventoryId: Types.ObjectId,
  context: InventoryServiceContext,
) {
  await validateFarmer(context);

  const inventoryExists = await Inventory.exists({
    _id: inventoryId,
    farmerId: context.userId,
  });

  if (!inventoryExists) {
    throw new InventoryServiceError(
      "Inventory item not found",
      "INVENTORY_NOT_FOUND",
    );
  }

  return InventoryTransaction.find({
    inventoryId,
    farmerId: context.userId,
  })
    .sort({ createdAt: -1 })
    .lean();
}

// --------------------------------------------------
// Archive inventory
// --------------------------------------------------

export async function archiveInventory(
  inventoryId: Types.ObjectId,
  context: InventoryServiceContext,
): Promise<IInventory> {
  await validateFarmer(context);

  const inventory = await Inventory.findOne({
    _id: inventoryId,
    farmerId: context.userId,
  });

  if (!inventory) {
    throw new InventoryServiceError(
      "Inventory item not found",
      "INVENTORY_NOT_FOUND",
    );
  }

  if (inventory.status === InventoryStatus.ARCHIVED) {
    throw new InventoryServiceError(
      "Inventory item is already archived",
      "INVENTORY_ALREADY_ARCHIVED",
    );
  }

  // Recheck the reservation in the write so listing activation cannot race archival.
  const archived = await Inventory.findOneAndUpdate(
    {
      _id: inventoryId, farmerId: context.userId, status: InventoryStatus.ACTIVE,
      $or: [{ marketplaceReservedQuantity: 0 }, { marketplaceReservedQuantity: { $exists: false } }],
    },
    { $set: { status: InventoryStatus.ARCHIVED } },
    { returnDocument: "after" },
  );
  if (!archived) {
    throw new InventoryServiceError(
      "Inventory changed or has reserved stock. Refresh and release listings before archiving.",
      "INVENTORY_ARCHIVE_CONFLICT",
    );
  }
  return archived.toObject() as IInventory;
}

/**
 * Get active inventory items that have reached their
 * configured low-stock threshold.
 *
 * Out-of-stock items are reported separately in the dashboard.
 */
export async function getLowStockInventory(
  context: InventoryServiceContext,
): Promise<IInventory[]> {
  await validateFarmer(context);

  const items = await Inventory.find({
    farmerId: context.userId,
    status: InventoryStatus.ACTIVE,
    quantity: { $gt: 0 },
    $expr: {
      $and: [
        { $gt: ["$lowStockThreshold", 0] },
        { $lte: ["$quantity", "$lowStockThreshold"] },
      ],
    },
  })
    .sort({ quantity: 1, updatedAt: -1 })
    .lean();

  return items as IInventory[];
}

export interface InventoryDashboardSummary {
  totalItems: number;
  lowStockItems: number;
  outOfStockItems: number;
  categoryBreakdown: {
    category: InventoryCategory;
    count: number;
  }[];
}

/**
 * Get inventory dashboard statistics.
 */
export async function getInventoryDashboardSummary(
  context: InventoryServiceContext,
): Promise<InventoryDashboardSummary> {
  await validateFarmer(context);

  const baseFilter = {
    farmerId: context.userId,
    status: InventoryStatus.ACTIVE,
  };

  const [totalItems, lowStockItems, outOfStockItems, categoryBreakdown] =
    await Promise.all([
      Inventory.countDocuments(baseFilter),

      Inventory.countDocuments({
        ...baseFilter,
        quantity: { $gt: 0 },
        $expr: {
          $and: [
            { $gt: ["$lowStockThreshold", 0] },
            { $lte: ["$quantity", "$lowStockThreshold"] },
          ],
        },
      }),

      Inventory.countDocuments({
        ...baseFilter,
        quantity: { $lte: 0 },
      }),

      Inventory.aggregate<{
        _id: InventoryCategory;
        count: number;
      }>([
        { $match: baseFilter },
        {
          $group: {
            _id: "$category",
            count: { $sum: 1 },
          },
        },
        { $sort: { count: -1 } },
      ]),
    ]);

  return {
    totalItems,
    lowStockItems,
    outOfStockItems,
    categoryBreakdown: categoryBreakdown.map((item) => ({
      category: item._id,
      count: item.count,
    })),
  };
}
