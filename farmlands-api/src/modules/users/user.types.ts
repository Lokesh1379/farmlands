import { AdminRole } from "../auth/permissions/permission.types.js";
export enum UserRole {
  FARMER = "FARMER",
  CUSTOMER = "CUSTOMER",
  FACTORY = "FACTORY",
  EXPERT = "EXPERT",
  ORGANIZATION = "ORGANIZATION",
  ADMIN = "ADMIN",
}

export enum UserStatus {
  PENDING_VERIFICATION = "PENDING_VERIFICATION",
  ACTIVE = "ACTIVE",
  SUSPENDED = "SUSPENDED",
  DEACTIVATED = "DEACTIVATED",
}

export interface IUser {
  firstName: string;
  lastName: string;
  email?: string;
  phone?: string;
  passwordHash?: string;

  role: UserRole;
  adminRole?: AdminRole | null;

  status: UserStatus;
  avatarUrl?: string;

  isEmailVerified: boolean;
  isPhoneVerified: boolean;

  lastLoginAt?: Date;

  createdAt: Date;
  updatedAt: Date;
}
