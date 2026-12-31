import mongoose, { Schema, type Model } from "mongoose";
import {
  VerificationPurpose,
  VerificationMethod,
  type IVerificationToken,
} from "./verification.types.js";

const verificationTokenSchema = new Schema<IVerificationToken>(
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
    purpose: {
      type: String,
      enum: Object.values(VerificationPurpose),
      required: true,
      immutable: true,
    },
    method: {
      type: String,
      enum: Object.values(VerificationMethod),
      default: VerificationMethod.EMAIL,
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
    versionKey: false,
    collection: "verification_tokens",
  },
);

// Allow only one active email verification token per user.
verificationTokenSchema.index(
  { userId: 1, purpose: 1 },
  {
    unique: true,
    partialFilterExpression: {
      purpose: VerificationPurpose.EMAIL_VERIFICATION,
      consumedAt: null,
    },
    name: "unique_active_email_verification_per_user",
  },
);

// Find tokens belonging to a user and purpose.
verificationTokenSchema.index({
  userId: 1,
  purpose: 1,
  consumedAt: 1,
});

// Automatically clean up expired tokens.
verificationTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const VerificationToken: Model<IVerificationToken> =
  (mongoose.models.VerificationToken as Model<IVerificationToken>) ||
  mongoose.model<IVerificationToken>(
    "VerificationToken",
    verificationTokenSchema,
  );

export default VerificationToken;
