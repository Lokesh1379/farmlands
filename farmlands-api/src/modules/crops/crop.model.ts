import mongoose, { Schema, type Model } from "mongoose";

import type { ICrop } from "./crop.types.js";

import {
  CropCategory,
  CropSeason,
  CropStatus,
  CropAreaUnit,
} from "./crop.types.js";

const cropSchema = new Schema<ICrop>(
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
      required: true,
      immutable: true,
    },

    cropName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },

    category: {
      type: String,
      enum: Object.values(CropCategory),
      required: true,
    },

    variety: {
      type: String,
      default: null,
      trim: true,
      maxlength: 100,
    },

    season: {
      type: String,
      enum: Object.values(CropSeason),
      required: true,
    },

    cultivatedArea: {
      type: Number,
      required: true,
      min: 0,
      max: 100000,
    },

    areaUnit: {
      type: String,
      enum: Object.values(CropAreaUnit),
      required: true,
    },

    sowingDate: {
      type: Date,
      default: null,
    },

    expectedHarvestDate: {
      type: Date,
      default: null,
    },

    actualHarvestDate: {
      type: Date,
      default: null,
    },

    status: {
      type: String,
      enum: Object.values(CropStatus),
      default: CropStatus.PLANNED,
      required: true,
    },

    notes: {
      type: String,
      default: null,
      trim: true,
      maxlength: 1000,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: "crops",
  },
);

// Efficient farmer crop queries
cropSchema.index({
  farmerId: 1,
  createdAt: -1,
});

// Efficient farm-specific crop queries
cropSchema.index({
  farmId: 1,
  status: 1,
  createdAt: -1,
});

// Seasonal crop queries
cropSchema.index({
  farmerId: 1,
  season: 1,
  status: 1,
});

const Crop =
  (mongoose.models.Crop as Model<ICrop>) ||
  mongoose.model<ICrop>("Crop", cropSchema);

export default Crop;
