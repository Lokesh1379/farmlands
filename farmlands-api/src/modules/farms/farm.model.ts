import mongoose, { Schema, type Model } from "mongoose";

import type { IFarm } from "./farm.types.js";

import {
  FarmOwnershipType,
  FarmAreaUnit,
  FarmSoilType,
  FarmIrrigationSource,
  FarmStatus,
} from "./farm.types.js";

const farmAddressSchema = new Schema(
  {
    village: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    city: {
      type: String,
      default: null,
      trim: true,
      maxlength: 100,
    },
    district: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    state: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    postalCode: {
      type: String,
      default: null,
      trim: true,
    },
    country: {
      type: String,
      required: true,
      default: "India",
      trim: true,
    },
  },
  { _id: false },
);

const farmLocationSchema = new Schema(
  {
    type: {
      type: String,
      enum: ["Point"],
      required: true,
      default: "Point",
    },
    coordinates: {
      type: [Number],
      required: true,
      validate: {
        validator: (coordinates: number[]) =>
          coordinates.length === 2 &&
          coordinates[0] >= -180 &&
          coordinates[0] <= 180 &&
          coordinates[1] >= -90 &&
          coordinates[1] <= 90,
        message: "Invalid GeoJSON coordinates",
      },
    },
  },
  { _id: false },
);

const farmSchema = new Schema<IFarm>(
  {
    farmerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
      index: true,
    },

    farmName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },

    ownershipType: {
      type: String,
      enum: Object.values(FarmOwnershipType),
      required: true,
    },

    totalArea: {
      type: Number,
      required: true,
      min: 0,
      max: 100000,
    },

    areaUnit: {
      type: String,
      enum: Object.values(FarmAreaUnit),
      required: true,
    },

    soilType: {
      type: String,
      enum: Object.values(FarmSoilType),
      default: null,
    },

    irrigationSources: {
      type: [
        {
          type: String,
          enum: Object.values(FarmIrrigationSource),
        },
      ],
      default: [],
    },

    address: {
      type: farmAddressSchema,
      required: true,
    },

    location: {
      type: farmLocationSchema,
      default: null,
    },

    status: {
      type: String,
      enum: Object.values(FarmStatus),
      default: FarmStatus.ACTIVE,
      required: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: "farms",
  },
);

// Efficient farmer-specific farm queries
farmSchema.index({ farmerId: 1, status: 1, createdAt: -1 });

// Geospatial queries
farmSchema.index({ location: "2dsphere" });

const Farm =
  (mongoose.models.Farm as Model<IFarm>) ||
  mongoose.model<IFarm>("Farm", farmSchema);

export default Farm;
