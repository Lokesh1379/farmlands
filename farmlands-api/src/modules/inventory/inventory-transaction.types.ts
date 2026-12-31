import type { Types } from "mongoose";

// Types of stock movements
export const InventoryTransactionType = {
  PURCHASE: "PURCHASE",
  HARVEST: "HARVEST",
  CONSUMPTION: "CONSUMPTION",
  SALE: "SALE",
  ADJUSTMENT: "ADJUSTMENT",
  TRANSFER_IN: "TRANSFER_IN",
  TRANSFER_OUT: "TRANSFER_OUT",
  WASTAGE: "WASTAGE",
} as const;

export type InventoryTransactionType =
  (typeof InventoryTransactionType)[keyof typeof InventoryTransactionType];

// Transaction reference types
export const InventoryReferenceType = {
  PURCHASE: "PURCHASE",
  CROP: "CROP",
  ORDER: "ORDER",
  FARM: "FARM",
  MANUAL: "MANUAL",
} as const;

export type InventoryReferenceType =
  (typeof InventoryReferenceType)[keyof typeof InventoryReferenceType];

// Inventory transaction document
export interface IInventoryTransaction {
  inventoryId: Types.ObjectId;
  farmerId: Types.ObjectId;

  transactionType: InventoryTransactionType;

  quantity: number;
  previousQuantity: number;
  newQuantity: number;

  referenceType: InventoryReferenceType | null;
  referenceId: Types.ObjectId | null;

  unitCost: number | null;

  notes: string | null;

  createdAt: Date;
}

// Create transaction validation
export const createInventoryTransactionSchema = {
  transactionType: InventoryTransactionType,
  referenceType: InventoryReferenceType,
} as const;
