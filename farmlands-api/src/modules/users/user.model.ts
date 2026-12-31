import mongoose, { Schema, type Model } from "mongoose";
import { AdminRole } from "../auth/permissions/permission.types.js";
import { UserRole, UserStatus, type IUser } from "./user.types.js";

const userSchema = new Schema<IUser>(
  {
    firstName: {
      type: String,
      required: [true, "First name is required"],
      trim: true,
      minlength: 2,
      maxlength: 50,
    },

    lastName: {
      type: String,
      required: [true, "Last name is required"],
      trim: true,
      maxlength: 50,
    },

    email: {
      type: String,
      lowercase: true,
      trim: true,
      maxlength: 254,
      match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    },

    phone: {
      type: String,
      trim: true,
      match: /^\+[1-9]\d{7,14}$/,
    },

    passwordHash: {
      type: String,
      select: false,
    },

    role: {
      type: String,
      enum: Object.values(UserRole),
      required: [true, "User role is required"],
      immutable: true,
    },

    adminRole: {
      type: String,
      enum: Object.values(AdminRole),
      default: null,
    },

    status: {
      type: String,
      enum: Object.values(UserStatus),
      default: UserStatus.PENDING_VERIFICATION,
    },

    avatarUrl: {
      type: String,
      trim: true,
    },

    isEmailVerified: {
      type: Boolean,
      default: false,
    },

    isPhoneVerified: {
      type: Boolean,
      default: false,
    },

    lastLoginAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: "users",
  },
);

// Validate user data before saving.
userSchema.pre("validate", function () {
  // Only ADMIN users can have an admin role.
  if (this.role !== UserRole.ADMIN && this.adminRole) {
    this.invalidate("adminRole", "Only ADMIN users can have an admin role");
  }

  if (this.role === UserRole.ADMIN && !this.adminRole) {
    this.invalidate("adminRole", "ADMIN users must have an admin role");
  }
  // Require at least one contact method.
  if (!this.email && !this.phone) {
    this.invalidate("email", "An email address or phone number is required");
  }

  // Only ADMIN users can have an admin role.
  if (this.role !== UserRole.ADMIN && this.adminRole) {
    this.invalidate("adminRole", "Only ADMIN users can have an admin role");
  }
});

// Unique email index, excluding documents without email.
userSchema.index(
  { email: 1 },
  {
    unique: true,
    partialFilterExpression: {
      email: { $type: "string" },
    },
  },
);

// Unique phone index, excluding documents without phone.
userSchema.index(
  { phone: 1 },
  {
    unique: true,
    partialFilterExpression: {
      phone: { $type: "string" },
    },
  },
);

// Role and status lookup.
userSchema.index({ role: 1, status: 1 });

// Reuse existing model during development.
const User: Model<IUser> =
  (mongoose.models.User as Model<IUser>) ||
  mongoose.model<IUser>("User", userSchema);

export default User;
