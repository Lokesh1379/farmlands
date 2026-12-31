import mongoose, { Schema, type Model } from "mongoose";

import type { IInventoryTransaction } from "./inventory-transaction.types.js";

import {
  InventoryTransactionType,
  InventoryReferenceType,
} from "./inventory-transaction.types.js";

const inventoryTransactionSchema = new Schema<IInventoryTransaction>(
  {
    inventoryId: {
      type: Schema.Types.ObjectId,
      ref: "Inventory",
      required: true,
      immutable: true,
    },

    farmerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },

    transactionType: {
      type: String,
      enum: Object.values(InventoryTransactionType),
      required: true,
      immutable: true,
    },

    quantity: {
      type: Number,
      required: true,
      min: 0,
    },

    previousQuantity: {
      type: Number,
      required: true,
      min: 0,
    },

    newQuantity: {
      type: Number,
      required: true,
      min: 0,
    },

    referenceType: {
      type: String,
      enum: Object.values(InventoryReferenceType),
      default: null,
    },

    referenceId: {
      type: Schema.Types.ObjectId,
      default: null,
    },

    unitCost: {
      type: Number,
      default: null,
      min: 0,
    },

    notes: {
      type: String,
      default: null,
      trim: true,
      maxlength: 1000,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
    collection: "inventory_transactions",
  },
);

// Inventory movement history
inventoryTransactionSchema.index({
  inventoryId: 1,
  createdAt: -1,
});

// Farmer's complete inventory history
inventoryTransactionSchema.index({
  farmerId: 1,
  createdAt: -1,
});

// Reference-based transaction lookup
inventoryTransactionSchema.index({
  referenceType: 1,
  referenceId: 1,
});

const InventoryTransaction =
  (mongoose.models.InventoryTransaction as Model<IInventoryTransaction>) ||
  mongoose.model<IInventoryTransaction>(
    "InventoryTransaction",
    inventoryTransactionSchema,
  );

export default InventoryTransaction;
