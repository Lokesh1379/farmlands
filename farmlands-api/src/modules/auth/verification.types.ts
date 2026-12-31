import type { Types } from "mongoose";

export enum VerificationPurpose {
  EMAIL_VERIFICATION = "EMAIL_VERIFICATION",
  PHONE_VERIFICATION = "PHONE_VERIFICATION",
  PASSWORD_RESET = "PASSWORD_RESET",
}

export enum VerificationMethod {
  EMAIL = "EMAIL",
  PHONE = "PHONE",
}

export interface IVerificationToken {
  userId: Types.ObjectId;
  tokenHash: string;
  purpose: VerificationPurpose;
  method?: VerificationMethod;
  expiresAt: Date;
  consumedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}
