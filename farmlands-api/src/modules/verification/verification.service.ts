import mongoose, { Schema } from "mongoose";
import { UserRole } from "../users/user.types.js";
import {
  VerificationStatus,
  type IRoleVerification,
} from "./verification.types.js";

const schema = new Schema<IRoleVerification>(
  {
    userId: {
      type: String,
      required: true,
      lowercase: true,
      match: /^[a-f0-9]{24}$/,
    },
    role: { type: String, required: true, enum: Object.values(UserRole) },
    status: {
      type: String,
      required: true,
      enum: Object.values(VerificationStatus),
    },
    verifiedAt: Date,
    expiresAt: Date,
  },
  { timestamps: true },
);

schema.index({ userId: 1, role: 1 }, { unique: true });
export const RoleVerification = mongoose.model("RoleVerification", schema);

export async function isRoleVerified(
  userId: string,
  role: UserRole,
): Promise<boolean> {
  if (!mongoose.isObjectIdOrHexString(userId)) return false;
  const now = new Date();
  return Boolean(
    await RoleVerification.exists({
      userId,
      role,
      status: VerificationStatus.APPROVED,
      verifiedAt: { $lte: now },
      $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
    }),
  );
}
