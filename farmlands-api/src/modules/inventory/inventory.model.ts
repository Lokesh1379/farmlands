import mongoose, { Schema, type Model } from "mongoose";

import type { IInventory } from "./inventory.types.js";

import {
  InventoryCategory,
  InventoryUnit,
  InventoryStatus,
} from "./inventory.types.js";

const inventorySchema = new Schema<IInventory>(
  {
    farmerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },

    farmId: {
      type: Schema.Types.ObjectId,
      ref: "Farm",
      default: null,
    },

    cropId: {
      type: Schema.Types.ObjectId,
      ref: "Crop",
      default: null,
    },

    itemName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 150,
    },

    category: {
      type: String,
      enum: Object.values(InventoryCategory),
      required: true,
    },

    quantity: {
      type: Number,
      required: true,
      min: 0,
      max: 100000000,
    },

    unit: {
      type: String,
      enum: Object.values(InventoryUnit),
      required: true,
    },

    lowStockThreshold: {
      type: Number,
      default: 0,
      min: 0,
      max: 100000000,
    },

    supplierName: {
      type: String,
      default: null,
      trim: true,
      maxlength: 150,
    },

    purchaseDate: {
      type: Date,
      default: null,
    },

    unitCost: {
      type: Number,
      default: null,
      min: 0,
    },

    expiryDate: {
      type: Date,
      default: null,
    },

    notes: {
      type: String,
      default: null,
      trim: true,
      maxlength: 1000,
    },

    status: {
      type: String,
      enum: Object.values(InventoryStatus),
      default: InventoryStatus.ACTIVE,
      required: true,
    },
    marketplaceReservedQuantity: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: "inventory",
  },
);

// Farmer inventory queries
inventorySchema.index({
  farmerId: 1,
  status: 1,
  createdAt: -1,
});

// Farm-specific inventory queries
inventorySchema.index({
  farmId: 1,
  status: 1,
});

// Crop-related harvested produce queries
inventorySchema.index({
  cropId: 1,
  category: 1,
});

// Category filtering
inventorySchema.index({
  farmerId: 1,
  category: 1,
  status: 1,
});

const Inventory =
  (mongoose.models.Inventory as Model<IInventory>) ||
  mongoose.model<IInventory>("Inventory", inventorySchema);

export default Inventory;
