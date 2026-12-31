import type { Types } from "mongoose";

export interface ISession {
  userId: Types.ObjectId;

  tokenHash: string;

  deviceName?: string;
  userAgent?: string;
  ipAddress?: string;

  expiresAt: Date;
  lastSeenAt: Date;

  revokedAt?: Date | null;

  createdAt: Date;
  updatedAt: Date;
}
