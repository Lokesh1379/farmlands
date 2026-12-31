import type { Types } from "mongoose";
import { z } from "zod";

// Inventory categories
export const InventoryCategory = {
  SEEDS: "SEEDS",
  FERTILIZERS: "FERTILIZERS",
  PESTICIDES: "PESTICIDES",
  CROP_PROTECTION: "CROP_PROTECTION",
  EQUIPMENT: "EQUIPMENT",
  MACHINERY: "MACHINERY",
  IRRIGATION_SUPPLIES: "IRRIGATION_SUPPLIES",
  HARVESTED_PRODUCE: "HARVESTED_PRODUCE",
  OTHER: "OTHER",
} as const;

export type InventoryCategory =
  (typeof InventoryCategory)[keyof typeof InventoryCategory];

// Stock measurement units
export const InventoryUnit = {
  KILOGRAM: "KILOGRAM",
  GRAM: "GRAM",
  QUINTAL: "QUINTAL",
  TONNE: "TONNE",
  LITRE: "LITRE",
  MILLILITRE: "MILLILITRE",
  PIECE: "PIECE",
  UNIT: "UNIT",
  BAG: "BAG",
  PACKET: "PACKET",
  BOTTLE: "BOTTLE",
  BOX: "BOX",
  CRATE: "CRATE",
} as const;

export type InventoryUnit = (typeof InventoryUnit)[keyof typeof InventoryUnit];

// Inventory status
export const InventoryStatus = {
  ACTIVE: "ACTIVE",
  ARCHIVED: "ARCHIVED",
} as const;

export type InventoryStatus =
  (typeof InventoryStatus)[keyof typeof InventoryStatus];

// Inventory document
export interface IInventory {
  farmerId: Types.ObjectId;

  // Null means shared farmer-level inventory.
  farmId: Types.ObjectId | null;

  // Required for harvested produce.
  cropId: Types.ObjectId | null;

  itemName: string;
  category: InventoryCategory;

  quantity: number;
  unit: InventoryUnit;

  lowStockThreshold: number;

  supplierName: string | null;
  purchaseDate: Date | null;
  unitCost: number | null;

  expiryDate: Date | null;
  notes: string | null;

  status: InventoryStatus;
  marketplaceReservedQuantity: number;
  createdAt: Date;
  updatedAt: Date;
}

// Date validation helper
const optionalDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must use YYYY-MM-DD format")
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);

    return (
      !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
    );
  }, "Invalid calendar date")
  .nullable()
  .optional();

const optionalObjectIdSchema = z
  .string()
  .regex(/^[a-f\d]{24}$/i, "Invalid ID")
  .nullable()
  .optional();

// Shared inventory fields
const inventoryFieldsSchema = {
  itemName: z.string().trim().min(2).max(150),

  category: z.nativeEnum(InventoryCategory),

  quantity: z.number().positive().max(100000000),

  unit: z.nativeEnum(InventoryUnit),

  lowStockThreshold: z.number().min(0).max(100000000).default(0),

  supplierName: z.string().trim().min(2).max(150).nullable().optional(),

  purchaseDate: optionalDateSchema,

  unitCost: z.number().min(0).max(100000000).nullable().optional(),

  expiryDate: optionalDateSchema,

  notes: z.string().trim().max(1000).nullable().optional(),
};

// Create inventory validation
export const createInventorySchema = z
  .object({
    farmId: optionalObjectIdSchema,

    cropId: optionalObjectIdSchema,

    ...inventoryFieldsSchema,
  })
  .strict()
  .refine(
    (data) => {
      if (data.category === InventoryCategory.HARVESTED_PRODUCE) {
        return Boolean(data.farmId && data.cropId);
      }

      return !data.cropId;
    },
    {
      message:
        "Harvested produce must belong to a farm and crop. Other inventory categories cannot have a crop ID.",
      path: ["cropId"],
    },
  )
  .refine(
    (data) =>
      !data.purchaseDate ||
      !data.expiryDate ||
      data.expiryDate >= data.purchaseDate,
    {
      message: "Expiry date cannot be before purchase date",
      path: ["expiryDate"],
    },
  );

// Update inventory validation
export const updateInventorySchema = z
  .object({
    itemName: inventoryFieldsSchema.itemName.optional(),

    category: inventoryFieldsSchema.category.optional(),

    quantity: inventoryFieldsSchema.quantity.optional(),

    unit: inventoryFieldsSchema.unit.optional(),

    lowStockThreshold: inventoryFieldsSchema.lowStockThreshold.optional(),

    supplierName: inventoryFieldsSchema.supplierName,

    purchaseDate: optionalDateSchema,

    unitCost: inventoryFieldsSchema.unitCost,

    expiryDate: optionalDateSchema,

    notes: inventoryFieldsSchema.notes,
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one inventory field must be provided",
  });

export type CreateInventoryInput = z.infer<typeof createInventorySchema>;

export type UpdateInventoryInput = z.infer<typeof updateInventorySchema>;
