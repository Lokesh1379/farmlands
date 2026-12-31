import mongoose, { Schema, type Model } from "mongoose";

import type { ISession } from "./session.types.js";

const sessionSchema = new Schema<ISession>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },

    tokenHash: {
      type: String,
      required: true,
      select: false,
      immutable: true,
    },

    deviceName: {
      type: String,
      trim: true,
      maxlength: 150,
    },

    userAgent: {
      type: String,
      trim: true,
      maxlength: 1000,
    },

    ipAddress: {
      type: String,
      trim: true,
      maxlength: 45,
    },

    expiresAt: {
      type: Date,
      required: true,
    },

    lastSeenAt: {
      type: Date,
      default: Date.now,
    },

    revokedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: "sessions",
  },
);

// Every session token hash must be unique.
sessionSchema.index({ tokenHash: 1 }, { unique: true });

// Efficiently retrieve sessions belonging to a user.
sessionSchema.index({
  userId: 1,
  revokedAt: 1,
});

// Automatically delete expired sessions.
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// Reuse existing model during development.
const Session: Model<ISession> =
  (mongoose.models.Session as Model<ISession>) ||
  mongoose.model<ISession>("Session", sessionSchema);

export default Session;
