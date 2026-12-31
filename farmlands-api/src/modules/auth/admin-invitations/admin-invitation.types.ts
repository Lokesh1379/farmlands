import type { Types } from "mongoose";
import type { AdminRole } from "../permissions/permission.types.js";

export interface IAdminInvitation {
  email: string;
  firstName: string;
  lastName: string;
  adminRole: AdminRole;

  tokenHash: string;

  invitedBy: Types.ObjectId;

  acceptedAt?: Date | null;
  acceptedUserId?: Types.ObjectId | null;

  revokedAt?: Date | null;

  expiresAt: Date;

  createdAt: Date;
  updatedAt: Date;
}
