export enum AuthProvider {
  EMAIL_PASSWORD = "EMAIL_PASSWORD",
  GOOGLE = "GOOGLE",
  PHONE_OTP = "PHONE_OTP",
}

export interface IAuthIdentity {
  userId: import("mongoose").Types.ObjectId;

  provider: AuthProvider;

  /**
   * EMAIL_PASSWORD: normalized email
   * GOOGLE: Google's stable subject (sub)
   * PHONE_OTP: normalized E.164 phone number
   */
  providerSubject: string;

  /**
   * Only used for EMAIL_PASSWORD authentication.
   * Stored as an Argon2id hash, never plaintext.
   */
  passwordHash?: string;

  verifiedAt?: Date | null;

  createdAt: Date;
  updatedAt: Date;
}
