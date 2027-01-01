import type { Locale } from "../../localization/locale.js";
import type { Types } from "mongoose";

export enum OTPPurpose {
  LOGIN = "LOGIN",
  REGISTER = "REGISTER",
  VERIFY_PHONE = "VERIFY_PHONE",
  PASSWORD_RESET = "PASSWORD_RESET",
}

export interface IOTPChallenge {
  destination: string;

  purpose: OTPPurpose;
  locale?: Locale;

  // Account that requested the challenge (used for authenticated verification).
  userId?: Types.ObjectId | null;

  codeHash: string;

  expiresAt: Date;

  attempts: number;

  maxAttempts: number;

  resendCount: number;

  lastSentAt: Date;

  consumedAt: Date | null;

  createdAt: Date;

  updatedAt: Date;
}
