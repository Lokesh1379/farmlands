import mongoose, { Schema, type Model } from "mongoose";

import { AuthProvider, type IAuthIdentity } from "./auth.types.js";

const authIdentitySchema = new Schema<IAuthIdentity>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },

    provider: {
      type: String,
      enum: Object.values(AuthProvider),
      required: true,
      immutable: true,
    },

    providerSubject: {
      type: String,
      required: true,
      trim: true,
      immutable: true,
    },

    passwordHash: {
      type: String,
      select: false,
    },

    verifiedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: "auth_identities",
  },
);

// A provider identity can belong to only one account.
authIdentitySchema.index({ provider: 1, providerSubject: 1 }, { unique: true });

// One identity per provider for each FarmLand account.
authIdentitySchema.index({ userId: 1, provider: 1 }, { unique: true });

// Find all authentication methods belonging to a user.
authIdentitySchema.index({ userId: 1 });

// Validate provider-specific credentials.
authIdentitySchema.pre("validate", function () {
  if (this.provider === AuthProvider.EMAIL_PASSWORD && !this.passwordHash) {
    this.invalidate(
      "passwordHash",
      "Password hash is required for email authentication",
    );
  }

  if (this.provider !== AuthProvider.EMAIL_PASSWORD && this.passwordHash) {
    this.invalidate(
      "passwordHash",
      "Password hash is only allowed for email authentication",
    );
  }
});

// Reuse model during development.
const AuthIdentity: Model<IAuthIdentity> =
  (mongoose.models.AuthIdentity as Model<IAuthIdentity>) ||
  mongoose.model<IAuthIdentity>("AuthIdentity", authIdentitySchema);

export default AuthIdentity;
