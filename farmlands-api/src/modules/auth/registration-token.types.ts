import type { Types } from "mongoose";

export interface IRegistrationToken {
  phone: string;

  tokenHash: string;

  expiresAt: Date;

  consumedAt: Date | null;

  createdAt: Date;

  updatedAt: Date;
}
