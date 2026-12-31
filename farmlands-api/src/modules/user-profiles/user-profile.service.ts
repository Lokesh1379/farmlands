import mongoose, { Types } from "mongoose";

import User from "../users/user.model.js";
import UserProfile from "./user-profile.model.js";

import type {
  UpdateUserProfileInput,
  UpdateUserProfileLocationInput,
} from "./schemas/update-user-profile.schema.js";

import { createAuditLog } from "../audit/audit.service.js";
import { AuditAction, AuditStatus } from "../audit/audit.types.js";

export class UserProfileServiceError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "UserProfileServiceError";
  }
}

interface ProfileServiceContext {
  userId: Types.ObjectId;
  role: string;
  ipAddress?: string;
  userAgent?: string | null;
}

async function recordProfileAudit(options: {
  context: ProfileServiceContext;
  previousValue?: Record<string, unknown>;
  newValue?: Record<string, unknown>;
  reason: string;
}) {
  try {
    await createAuditLog({
      actor: {
        userId: options.context.userId,
        role: options.context.role,
      },
      action: AuditAction.USER_UPDATED,
      target: {
        resourceType: "USER_PROFILE",
        resourceId: options.context.userId,
      },
      status: AuditStatus.SUCCESS,
      previousValue: options.previousValue,
      newValue: options.newValue,
      metadata: {
        reason: options.reason,
      },
      ipAddress: options.context.ipAddress ?? null,
      userAgent: options.context.userAgent ?? null,
    });
  } catch (error) {
    console.error("User profile audit logging failed:", error);
  }
}

function getAddressSnapshot(address: {
  addressLine1: string | null;
  addressLine2: string | null;
  village: string | null;
  city: string | null;
  district: string | null;
  state: string | null;
  postalCode: string | null;
  country: string;
}) {
  return {
    addressLine1: address.addressLine1,
    addressLine2: address.addressLine2,
    village: address.village,
    city: address.city,
    district: address.district,
    state: address.state,
    postalCode: address.postalCode,
    country: address.country,
  };
}

function getLocationSnapshot(
  location: {
    type: "Point";
    coordinates: [number, number];
  } | null,
) {
  if (!location) {
    return null;
  }

  return {
    type: location.type,
    coordinates: [...location.coordinates] as [number, number],
  };
}

/**
 * Fetch the authenticated user's profile.
 */
export async function getUserProfile(userId: Types.ObjectId) {
  const profile = await UserProfile.findOne({ userId }).lean();

  if (!profile) {
    throw new UserProfileServiceError(
      "PROFILE_NOT_FOUND",
      "User profile not found",
    );
  }

  return profile;
}

/**
 * Update user profile information.
 *
 * User firstName and lastName are synchronized
 * between users and user_profiles collections.
 */
export async function updateUserProfile(
  input: UpdateUserProfileInput,
  context: ProfileServiceContext,
) {
  const mongoSession = await mongoose.startSession();

  try {
    const updatedProfile = await mongoSession.withTransaction(async () => {
      const user = await User.findById(context.userId).session(mongoSession);

      if (!user) {
        throw new UserProfileServiceError(
          "USER_NOT_FOUND",
          "User account not found",
        );
      }

      const profile = await UserProfile.findOne({
        userId: context.userId,
      }).session(mongoSession);

      if (!profile) {
        throw new UserProfileServiceError(
          "PROFILE_NOT_FOUND",
          "User profile not found",
        );
      }

      // Capture original values before making changes.
      const previousValue: Record<string, unknown> = {
        firstName: profile.firstName,
        lastName: profile.lastName,
        displayName: profile.displayName,
        avatarUrl: profile.avatarUrl,
        dateOfBirth: profile.dateOfBirth,
        gender: profile.gender,
        preferredLanguage: profile.preferredLanguage,
        address: getAddressSnapshot(profile.address),
      };

      // Synchronize firstName.
      if (input.firstName !== undefined) {
        user.firstName = input.firstName;
        profile.firstName = input.firstName;
      }

      // Synchronize lastName.
      if (input.lastName !== undefined) {
        user.lastName = input.lastName;
        profile.lastName = input.lastName;
      }

      if (input.displayName !== undefined) {
        profile.displayName = input.displayName;
      }

      if (input.avatarUrl !== undefined) {
        profile.avatarUrl = input.avatarUrl;
      }

      if (input.dateOfBirth !== undefined) {
        profile.dateOfBirth = input.dateOfBirth
          ? new Date(input.dateOfBirth)
          : null;
      }

      if (input.gender !== undefined) {
        profile.gender = input.gender;
      }

      if (input.preferredLanguage !== undefined) {
        profile.preferredLanguage = input.preferredLanguage;
      }

      // Preserve address fields omitted from the PATCH request.
      if (input.address !== undefined) {
        const addressChanges = input.address;

        profile.address = {
          addressLine1:
            addressChanges.addressLine1 !== undefined
              ? addressChanges.addressLine1
              : profile.address.addressLine1,

          addressLine2:
            addressChanges.addressLine2 !== undefined
              ? addressChanges.addressLine2
              : profile.address.addressLine2,

          village:
            addressChanges.village !== undefined
              ? addressChanges.village
              : profile.address.village,

          city:
            addressChanges.city !== undefined
              ? addressChanges.city
              : profile.address.city,

          district:
            addressChanges.district !== undefined
              ? addressChanges.district
              : profile.address.district,

          state:
            addressChanges.state !== undefined
              ? addressChanges.state
              : profile.address.state,

          postalCode:
            addressChanges.postalCode !== undefined
              ? addressChanges.postalCode
              : profile.address.postalCode,

          country:
            addressChanges.country !== undefined
              ? addressChanges.country
              : profile.address.country,
        };
      }

      // Save the user only when name fields change.
      if (input.firstName !== undefined || input.lastName !== undefined) {
        await user.save({ session: mongoSession });
      }

      await profile.save({ session: mongoSession });

      const newValue: Record<string, unknown> = {
        firstName: profile.firstName,
        lastName: profile.lastName,
        displayName: profile.displayName,
        avatarUrl: profile.avatarUrl,
        dateOfBirth: profile.dateOfBirth,
        gender: profile.gender,
        preferredLanguage: profile.preferredLanguage,
        address: getAddressSnapshot(profile.address),
      };

      return {
        profile,
        previousValue,
        newValue,
      };
    });

    if (!updatedProfile) {
      throw new Error("Profile update could not be completed");
    }

    await recordProfileAudit({
      context,
      previousValue: updatedProfile.previousValue,
      newValue: updatedProfile.newValue,
      reason: "PROFILE_UPDATED",
    });

    return updatedProfile.profile;
  } finally {
    await mongoSession.endSession();
  }
}

/**
 * Update user geographic location.
 *
 * Coordinates must be [longitude, latitude].
 */
export async function updateUserProfileLocation(
  input: UpdateUserProfileLocationInput,
  context: ProfileServiceContext,
) {
  const mongoSession = await mongoose.startSession();

  try {
    const result = await mongoSession.withTransaction(async () => {
      const profile = await UserProfile.findOne({
        userId: context.userId,
      }).session(mongoSession);

      if (!profile) {
        throw new UserProfileServiceError(
          "PROFILE_NOT_FOUND",
          "User profile not found",
        );
      }

      const previousLocation = getLocationSnapshot(profile.location);

      profile.location = {
        type: "Point",
        coordinates: input.coordinates,
      };

      await profile.save({ session: mongoSession });

      return {
        location: getLocationSnapshot(profile.location),
        previousLocation,
      };
    });

    if (!result) {
      throw new Error("Profile location update could not be completed");
    }

    await recordProfileAudit({
      context,
      previousValue: {
        locationSet: result.previousLocation !== null,
      },
      newValue: {
        locationSet: result.location !== null,
      },
      reason: "PROFILE_LOCATION_UPDATED",
    });

    return {
      location: result.location,
    };
  } finally {
    await mongoSession.endSession();
  }
}

/**
 * Delete the user's saved geographic location.
 */
export async function deleteUserProfileLocation(
  context: ProfileServiceContext,
) {
  const mongoSession = await mongoose.startSession();

  try {
    const previousLocation = await mongoSession.withTransaction(async () => {
      const profile = await UserProfile.findOne({
        userId: context.userId,
      }).session(mongoSession);

      if (!profile) {
        throw new UserProfileServiceError(
          "PROFILE_NOT_FOUND",
          "User profile not found",
        );
      }

      const existingLocation = getLocationSnapshot(profile.location);

      profile.location = null;

      await profile.save({ session: mongoSession });

      return existingLocation;
    });

    await recordProfileAudit({
      context,
      previousValue: {
        locationSet: previousLocation !== null,
      },
      newValue: {
        locationSet: false,
      },
      reason: "PROFILE_LOCATION_DELETED",
    });

    return {
      location: null,
    };
  } finally {
    await mongoSession.endSession();
  }
}
