import type { Types } from "mongoose";
import { z } from "zod";

/* -------------------------------------------------------------------------- */
/* Enums                                                                      */
/* -------------------------------------------------------------------------- */

export const FarmerFarmingType = {
  FIELD_CROPS: "FIELD_CROPS",
  HORTICULTURE: "HORTICULTURE",
  DAIRY: "DAIRY",
  POULTRY: "POULTRY",
  LIVESTOCK: "LIVESTOCK",
  FISHERIES: "FISHERIES",
  MIXED: "MIXED",
  OTHER: "OTHER",
} as const;

export type FarmerFarmingType =
  (typeof FarmerFarmingType)[keyof typeof FarmerFarmingType];

export const FarmingPractice = {
  CONVENTIONAL: "CONVENTIONAL",
  ORGANIC: "ORGANIC",
  NATURAL: "NATURAL",
  INTEGRATED: "INTEGRATED",
  HYDROPONICS: "HYDROPONICS",
  PERMACULTURE: "PERMACULTURE",
  OTHER: "OTHER",
} as const;

export type FarmingPractice =
  (typeof FarmingPractice)[keyof typeof FarmingPractice];

export const FarmerOccupation = {
  FARMING: "FARMING",
  FARMING_AND_OTHER: "FARMING_AND_OTHER",
  OTHER: "OTHER",
} as const;

export type FarmerOccupation =
  (typeof FarmerOccupation)[keyof typeof FarmerOccupation];

export const FarmerVerificationStatus = {
  NOT_STARTED: "NOT_STARTED",
  PENDING: "PENDING",
  VERIFIED: "VERIFIED",
  REJECTED: "REJECTED",
} as const;

export type FarmerVerificationStatus =
  (typeof FarmerVerificationStatus)[keyof typeof FarmerVerificationStatus];

/* -------------------------------------------------------------------------- */
/* Farmer Profile Interface                                                   */
/* -------------------------------------------------------------------------- */

export interface IFarmerProfile {
  userId: Types.ObjectId;

  farmingExperienceYears: number | null;

  primaryFarmingType: FarmerFarmingType | null;

  farmingPractices: FarmingPractice[];

  primaryOccupation: FarmerOccupation | null;

  verificationStatus: FarmerVerificationStatus;

  verificationRemarks: string | null;

  profileCompletionPercentage: number;

  createdAt: Date;
  updatedAt: Date;
}

/* -------------------------------------------------------------------------- */
/* Update Farmer Profile Schema                                               */
/* -------------------------------------------------------------------------- */

export const updateFarmerProfileSchema = z
  .object({
    farmingExperienceYears: z
      .number()
      .int()
      .min(0)
      .max(100)
      .nullable()
      .optional(),

    primaryFarmingType: z.nativeEnum(FarmerFarmingType).nullable().optional(),

    farmingPractices: z
      .array(z.nativeEnum(FarmingPractice))
      .max(7)
      .refine(
        (practices) => new Set(practices).size === practices.length,
        "Duplicate farming practices are not allowed",
      )
      .optional(),

    primaryOccupation: z.nativeEnum(FarmerOccupation).nullable().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one farmer profile field must be provided",
  });

export type UpdateFarmerProfileInput = z.infer<
  typeof updateFarmerProfileSchema
>;
