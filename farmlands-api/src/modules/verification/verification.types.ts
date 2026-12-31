import { UserRole } from "../users/user.types.js";

export enum VerificationStatus {
  PENDING = "PENDING",
  UNDER_REVIEW = "UNDER_REVIEW",
  APPROVED = "APPROVED",
  REJECTED = "REJECTED",
  EXPIRED = "EXPIRED",
}

export interface IRoleVerification {
  userId: string;
  role: UserRole;
  status: VerificationStatus;
  verifiedAt?: Date | null;
  expiresAt?: Date | null;
}
