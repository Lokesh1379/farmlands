import mongoose, { Types } from "mongoose";

import User from "../users/user.model.js";
import { UserStatus } from "../users/user.types.js";

import FarmerProfile from "./farmer-profile.model.js";

import type {
  IFarmerProfile,
  UpdateFarmerProfileInput,
} from "./farmer-profile.types.js";

import { createAuditLog } from "../audit/audit.service.js";
import { AuditAction, AuditStatus } from "../audit/audit.types.js";

export class FarmerProfileServiceError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "FarmerProfileServiceError";
  }
}

interface FarmerProfileContext {
  userId: Types.ObjectId;
  role: string;
  ipAddress?: string;
  userAgent?: string | null;
}

/* -------------------------------------------------------------------------- */
/* Farmer Authorization                                                       */
/* -------------------------------------------------------------------------- */

async function validateFarmer(userId: Types.ObjectId) {
  const user = await User.findById(userId);

  if (!user) {
    throw new FarmerProfileServiceError(
      "USER_NOT_FOUND",
      "Farmer account not found",
    );
  }

  if (user.role !== "FARMER") {
    throw new FarmerProfileServiceError(
      "FARMER_ACCESS_REQUIRED",
      "Only registered farmers can access this resource",
    );
  }

  if (user.status !== UserStatus.ACTIVE) {
    throw new FarmerProfileServiceError(
      "ACCOUNT_NOT_ACTIVE",
      "Your account is not active",
    );
  }

  return user;
}

/* -------------------------------------------------------------------------- */
/* Profile Completion                                                        */
/* -------------------------------------------------------------------------- */

function calculateProfileCompletion(profile: Partial<IFarmerProfile>): number {
  const completedFields = [
    profile.farmingExperienceYears !== null &&
      profile.farmingExperienceYears !== undefined,

    Boolean(profile.primaryFarmingType),

    Boolean(profile.farmingPractices?.length),

    Boolean(profile.primaryOccupation),
  ];

  const completedCount = completedFields.filter(Boolean).length;

  return Math.round((completedCount / completedFields.length) * 100);
}

/* -------------------------------------------------------------------------- */
/* Create Or Retrieve Farmer Profile                                          */
/* -------------------------------------------------------------------------- */

export async function getOrCreateFarmerProfile(userId: Types.ObjectId) {
  await validateFarmer(userId);

  try {
    const profile = await FarmerProfile.findOneAndUpdate(
      { userId },
      {
        $setOnInsert: {
          userId,
        },
      },
      {
        returnDocument: "after",
        upsert: true,
        runValidators: true,
        setDefaultsOnInsert: true,
      },
    );

    if (!profile) {
      throw new Error("Farmer profile could not be created");
    }

    return profile;
  } catch (error) {
    // Handle simultaneous first-time profile creation.
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === 11000
    ) {
      const existingProfile = await FarmerProfile.findOne({ userId });

      if (existingProfile) {
        return existingProfile;
      }
    }

    throw error;
  }
}

/* -------------------------------------------------------------------------- */
/* Get Farmer Profile                                                        */
/* -------------------------------------------------------------------------- */

export async function getFarmerProfile(userId: Types.ObjectId) {
  return getOrCreateFarmerProfile(userId);
}

/* -------------------------------------------------------------------------- */
/* Audit Logging                                                              */
/* -------------------------------------------------------------------------- */

async function recordFarmerProfileAudit(options: {
  context: FarmerProfileContext;
  previousValue: Record<string, unknown>;
  newValue: Record<string, unknown>;
}) {
  try {
    await createAuditLog({
      actor: {
        userId: options.context.userId,
        role: options.context.role,
      },
      action: AuditAction.USER_UPDATED,
      target: {
        resourceType: "FARMER_PROFILE",
        resourceId: options.context.userId,
      },
      status: AuditStatus.SUCCESS,
      previousValue: options.previousValue,
      newValue: options.newValue,
      metadata: {
        reason: "FARMER_PROFILE_UPDATED",
      },
      ipAddress: options.context.ipAddress ?? null,
      userAgent: options.context.userAgent ?? null,
    });
  } catch (error) {
    console.error("Farmer profile audit logging failed:", error);
  }
}

/* -------------------------------------------------------------------------- */
/* Update Farmer Profile                                                      */
/* -------------------------------------------------------------------------- */

export async function updateFarmerProfile(
  input: UpdateFarmerProfileInput,
  context: FarmerProfileContext,
) {
  await validateFarmer(context.userId);

  const mongoSession = await mongoose.startSession();

  try {
    const result = await mongoSession.withTransaction(async () => {
      const profile = await FarmerProfile.findOne({
        userId: context.userId,
      }).session(mongoSession);

      if (!profile) {
        throw new FarmerProfileServiceError(
          "PROFILE_NOT_FOUND",
          "Farmer profile not found",
        );
      }

      const previousValue = {
        farmingExperienceYears: profile.farmingExperienceYears,
        primaryFarmingType: profile.primaryFarmingType,
        farmingPractices: [...profile.farmingPractices],
        primaryOccupation: profile.primaryOccupation,
        profileCompletionPercentage: profile.profileCompletionPercentage,
      };

      if (input.farmingExperienceYears !== undefined) {
        profile.farmingExperienceYears = input.farmingExperienceYears;
      }

      if (input.primaryFarmingType !== undefined) {
        profile.primaryFarmingType = input.primaryFarmingType;
      }

      if (input.farmingPractices !== undefined) {
        profile.farmingPractices = input.farmingPractices;
      }

      if (input.primaryOccupation !== undefined) {
        profile.primaryOccupation = input.primaryOccupation;
      }

      // Calculated by backend, never accepted from the client.
      profile.profileCompletionPercentage = calculateProfileCompletion(profile);

      await profile.save({ session: mongoSession });

      const newValue = {
        farmingExperienceYears: profile.farmingExperienceYears,
        primaryFarmingType: profile.primaryFarmingType,
        farmingPractices: [...profile.farmingPractices],
        primaryOccupation: profile.primaryOccupation,
        profileCompletionPercentage: profile.profileCompletionPercentage,
      };

      return {
        profile,
        previousValue,
        newValue,
      };
    });

    if (!result) {
      throw new Error("Farmer profile update could not be completed");
    }

    await recordFarmerProfileAudit({
      context,
      previousValue: result.previousValue,
      newValue: result.newValue,
    });

    return result.profile;
  } finally {
    await mongoSession.endSession();
  }
}
