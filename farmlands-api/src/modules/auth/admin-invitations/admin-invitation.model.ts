import mongoose, { Schema, type Model } from "mongoose";

import type { IAdminInvitation } from "./admin-invitation.types.js";
import { AdminRole } from "../permissions/permission.types.js";

const adminInvitationSchema = new Schema<IAdminInvitation>(
  {
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
      immutable: true,
    },

    firstName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 50,
      immutable: true,
    },

    lastName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 50,
      immutable: true,
    },

    adminRole: {
      type: String,
      enum: Object.values(AdminRole),
      required: true,
      immutable: true,
    },

    tokenHash: {
      type: String,
      required: true,
      unique: true,
      select: false,
      immutable: true,
    },

    invitedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },

    acceptedAt: {
      type: Date,
      default: null,
    },

    acceptedUserId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    revokedAt: {
      type: Date,
      default: null,
    },

    expiresAt: {
      type: Date,
      required: true,
      immutable: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: "admin_invitations",
  },
);


// Find invitations by email and creation date.
adminInvitationSchema.index({
  email: 1,
  createdAt: -1,
});

// Find invitations created by an administrator.
adminInvitationSchema.index({
  invitedBy: 1,
  createdAt: -1,
});

// Support expiration queries.
adminInvitationSchema.index({
  expiresAt: 1,
});

const AdminInvitation: Model<IAdminInvitation> =
  (mongoose.models.AdminInvitation as Model<IAdminInvitation>) ||
  mongoose.model<IAdminInvitation>("AdminInvitation", adminInvitationSchema);

export default AdminInvitation;
