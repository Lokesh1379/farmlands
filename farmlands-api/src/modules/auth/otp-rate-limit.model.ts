import mongoose, { Schema, type Model } from "mongoose";

export type OTPRateLimitWindow = "HOURLY" | "DAILY";

export interface IOTPRateLimit {
  destination: string;
  window: OTPRateLimitWindow;
  windowStartedAt: Date;
  count: number;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const otpRateLimitSchema = new Schema<IOTPRateLimit>(
  {
    destination: {
      type: String,
      required: true,
      trim: true,
    },

    window: {
      type: String,
      enum: ["HOURLY", "DAILY"],
      required: true,
    },

    windowStartedAt: {
      type: Date,
      required: true,
    },

    count: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },

    expiresAt: {
      type: Date,
      required: true,
    },
  },
  {
    timestamps: true,
    collection: "otp_rate_limits",
  },
);

// One counter per phone number and time window.
otpRateLimitSchema.index(
  {
    destination: 1,
    window: 1,
    windowStartedAt: 1,
  },
  {
    unique: true,
  },
);

// Automatically clean up expired rate-limit records.
otpRateLimitSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const OTPRateLimit: Model<IOTPRateLimit> =
  (mongoose.models.OTPRateLimit as Model<IOTPRateLimit>) ||
  mongoose.model<IOTPRateLimit>("OTPRateLimit", otpRateLimitSchema);

export default OTPRateLimit;
