import mongoose, { Schema, type Model } from "mongoose";

import type {
  IUserProfile,
  IUserProfileAddress,
} from "./user-profile.types.js";

const addressSchema = new Schema<IUserProfileAddress>(
  {
    addressLine1: {
      type: String,
      default: null,
      trim: true,
      maxlength: 150,
    },
    addressLine2: {
      type: String,
      default: null,
      trim: true,
      maxlength: 150,
    },
    village: {
      type: String,
      default: null,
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
      default: null,
      trim: true,
      maxlength: 100,
    },
    state: {
      type: String,
      default: null,
      trim: true,
      maxlength: 100,
    },
    postalCode: {
      type: String,
      default: null,
      trim: true,
      maxlength: 20,
    },
    country: {
      type: String,
      default: "India",
      trim: true,
      maxlength: 100,
    },
  },
  {
    _id: false,
    versionKey: false,
  },
);

const locationSchema = new Schema(
  {
    type: {
      type: String,
      enum: ["Point"],
      required: true,
    },
    coordinates: {
      type: [Number],
      required: true,
      validate: {
        validator: (coordinates: number[]) =>
          coordinates.length === 2 &&
          coordinates.every(Number.isFinite) &&
          coordinates[0] >= -180 &&
          coordinates[0] <= 180 &&
          coordinates[1] >= -90 &&
          coordinates[1] <= 90,
        message:
          "Location must contain valid [longitude, latitude] coordinates",
      },
    },
  },
  {
    _id: false,
    versionKey: false,
  },
);

const userProfileSchema = new Schema<IUserProfile>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },

    firstName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 50,
    },

    lastName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 50,
    },

    displayName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },

    avatarUrl: {
      type: String,
      default: null,
      trim: true,
      maxlength: 2048,
    },

    dateOfBirth: {
      type: Date,
      default: null,
    },

    gender: {
      type: String,
      default: null,
      trim: true,
      maxlength: 30,
    },

    preferredLanguage: {
      type: String,
      required: true,
      default: "en",
      trim: true,
      lowercase: true,
      maxlength: 10,
    },

    address: {
      type: addressSchema,
      default: () => ({}),
    },

    location: {
      type: locationSchema,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: "user_profiles",
  },
);

// One profile per user.
userProfileSchema.index({ userId: 1 }, { unique: true });

// Geographic queries.
userProfileSchema.index({ location: "2dsphere" });

const UserProfile: Model<IUserProfile> =
  (mongoose.models.UserProfile as Model<IUserProfile>) ||
  mongoose.model<IUserProfile>("UserProfile", userProfileSchema);

export default UserProfile;
