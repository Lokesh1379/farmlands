import mongoose, { Schema } from "mongoose";

import type { IRegistrationToken } from "./registration-token.types.js";

const registrationTokenSchema = new Schema<IRegistrationToken>(
  {
    phone: {
      type: String,
      required: true,
      trim: true,
      immutable: true,
    },

    tokenHash: {
      type: String,
      required: true,
      unique: true,
      select: false,
      immutable: true,
    },

    expiresAt: {
      type: Date,
      required: true,
    },

    consumedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    collection: "registration_tokens",
  },
);

// Automatically remove expired registration tokens.
registrationTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// Find registration tokens belonging to a phone number.
registrationTokenSchema.index({
  phone: 1,
  consumedAt: 1,
});

const RegistrationToken =
  mongoose.models.RegistrationToken ??
  mongoose.model<IRegistrationToken>(
    "RegistrationToken",
    registrationTokenSchema,
  );

export default RegistrationToken;
