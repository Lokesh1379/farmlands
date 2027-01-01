import { supportedLocales } from "../../localization/locale.js";
import mongoose, { Schema } from "mongoose";

import { OTPPurpose, type IOTPChallenge } from "./otp-challenge.types.js";

const otpChallengeSchema = new Schema<IOTPChallenge>(
  {
    destination: {
      type: String,
      required: true,
      trim: true,
      immutable: true,
    },

    purpose: {
      type: String,
      enum: Object.values(OTPPurpose),
      required: true,
      immutable: true,
    },

    locale: { type: String, enum: supportedLocales, default: "en", immutable: true },

    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
      immutable: true,
    },

    codeHash: {
      type: String,
      required: true,
      select: false,
    },

    expiresAt: {
      type: Date,
      required: true,
    },

    attempts: {
      type: Number,
      default: 0,
      min: 0,
    },

    maxAttempts: {
      type: Number,
      default: 5,
      min: 1,
    },

    resendCount: {
      type: Number,
      default: 0,
      min: 0,
    },

    lastSentAt: {
      type: Date,
      required: true,
      default: Date.now,
    },

    consumedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    collection: "otp_challenges",
  },
);

// Automatically remove expired OTP challenges.
otpChallengeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// Efficiently find OTP challenges by destination and purpose.
otpChallengeSchema.index({
  destination: 1,
  purpose: 1,
  consumedAt: 1,
  createdAt: -1,
});

// Efficiently find account-owned verification challenges.
otpChallengeSchema.index({
  userId: 1,
  purpose: 1,
  createdAt: -1,
});
// Ensure only one active OTP challenge per destination, purpose and user.
otpChallengeSchema.index(
  {
    destination: 1,
    purpose: 1,
    userId: 1,
  },
  {
    unique: true,
    partialFilterExpression: {
      consumedAt: null,
    },
    name: "unique_active_otp_challenge",
  },
);
const OTPChallenge =
  mongoose.models.OTPChallenge ??
  mongoose.model<IOTPChallenge>("OTPChallenge", otpChallengeSchema);

export default OTPChallenge;
