import mongoose, { Schema, type Model } from "mongoose";

import type { IFarmerProfile } from "./farmer-profile.types.js";

import {
  FarmerFarmingType,
  FarmingPractice,
  FarmerOccupation,
  FarmerVerificationStatus,
} from "./farmer-profile.types.js";

const farmerProfileSchema = new Schema<IFarmerProfile>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },

    farmingExperienceYears: {
      type: Number,
      default: null,
      min: 0,
      max: 100,
    },

    primaryFarmingType: {
      type: String,
      enum: Object.values(FarmerFarmingType),
      default: null,
    },

    farmingPractices: {
      type: [
        {
          type: String,
          enum: Object.values(FarmingPractice),
        },
      ],
      default: [],
    },

    primaryOccupation: {
      type: String,
      enum: Object.values(FarmerOccupation),
      default: null,
    },

    verificationStatus: {
      type: String,
      enum: Object.values(FarmerVerificationStatus),
      default: FarmerVerificationStatus.NOT_STARTED,
    },

    verificationRemarks: {
      type: String,
      default: null,
      trim: true,
      maxlength: 1000,
    },

    profileCompletionPercentage: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: "farmer_profiles",
  },
);

// One farmer profile per user.
farmerProfileSchema.index(
  { userId: 1 },
  { unique: true, name: "unique_farmer_profile_user" },
);

const FarmerProfile: Model<IFarmerProfile> =
  (mongoose.models.FarmerProfile as Model<IFarmerProfile>) ||
  mongoose.model<IFarmerProfile>("FarmerProfile", farmerProfileSchema);

export default FarmerProfile;
