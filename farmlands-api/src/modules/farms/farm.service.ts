import { Types } from "mongoose";

import User from "../users/user.model.js";
import Farm from "./farm.model.js";

import {
  FarmStatus,
  type IFarm,
  type CreateFarmInput,
  type UpdateFarmInput,
} from "./farm.types.js";

export class FarmServiceError extends Error {
  constructor(
    message: string,
    public readonly code: string,
  ) {
    super(message);
    this.name = "FarmServiceError";
  }
}

export interface FarmServiceContext {
  userId: Types.ObjectId;
  role: string;
}

function toFarmLocation(
  location: CreateFarmInput["location"],
): IFarm["location"] {
  if (!location) return null;

  return {
    type: "Point",
    coordinates: location.coordinates,
  };
}

/**
 * Validate that the current account is an active farmer.
 */
async function validateFarmer(userId: Types.ObjectId): Promise<void> {
  const user = await User.findById(userId).select("role status").lean();

  if (!user) {
    throw new FarmServiceError("User not found", "USER_NOT_FOUND");
  }

  if (user.role !== "FARMER") {
    throw new FarmServiceError(
      "Only farmers can manage farms",
      "FARMER_ACCESS_REQUIRED",
    );
  }

  if (user.status !== "ACTIVE") {
    throw new FarmServiceError(
      "Your account is not active",
      "ACCOUNT_NOT_ACTIVE",
    );
  }
}

/**
 * Validate service context and farmer account.
 */
async function validateContext(context: FarmServiceContext): Promise<void> {
  if (context.role !== "FARMER") {
    throw new FarmServiceError(
      "Only farmers can manage farms",
      "FARMER_ACCESS_REQUIRED",
    );
  }

  await validateFarmer(context.userId);
}

/**
 * Create a new farm.
 */
export async function createFarm(
  input: CreateFarmInput,
  context: FarmServiceContext,
): Promise<IFarm> {
  await validateContext(context);

  const farm = await Farm.create({
    ...input,
    farmerId: context.userId,
    location: toFarmLocation(input.location),
  });

  return farm.toObject() as IFarm;
}

/**
 * Get all farms belonging to the current farmer.
 */
export async function getMyFarms(
  context: FarmServiceContext,
): Promise<IFarm[]> {
  await validateContext(context);

  const farms = await Farm.find({
    farmerId: context.userId,
  })
    .sort({ createdAt: -1 })
    .lean();

  return farms as IFarm[];
}

/**
 * Get one farm belonging to the current farmer.
 */
export async function getFarmById(
  farmId: Types.ObjectId,
  context: FarmServiceContext,
): Promise<IFarm> {
  await validateContext(context);

  const farm = await Farm.findOne({
    _id: farmId,
    farmerId: context.userId,
  }).lean();

  if (!farm) {
    throw new FarmServiceError("Farm not found", "FARM_NOT_FOUND");
  }

  return farm as IFarm;
}

/**
 * Update an existing farm.
 */
export async function updateFarm(
  farmId: Types.ObjectId,
  input: UpdateFarmInput,
  context: FarmServiceContext,
): Promise<IFarm> {
  await validateContext(context);

  const farm = await Farm.findOne({
    _id: farmId,
    farmerId: context.userId,
  });

  if (!farm) {
    throw new FarmServiceError("Farm not found", "FARM_NOT_FOUND");
  }

  // Only update fields supplied by the farmer.
  if (input.farmName !== undefined) {
    farm.farmName = input.farmName;
  }

  if (input.ownershipType !== undefined) {
    farm.ownershipType = input.ownershipType;
  }

  if (input.totalArea !== undefined) {
    farm.totalArea = input.totalArea;
  }

  if (input.areaUnit !== undefined) {
    farm.areaUnit = input.areaUnit;
  }

  if (input.soilType !== undefined) {
    farm.soilType = input.soilType;
  }

  if (input.irrigationSources !== undefined) {
    farm.irrigationSources = input.irrigationSources;
  }

  if (input.address !== undefined) {
    farm.address = {
      ...farm.address,
      ...input.address,
    };
  }

  if (input.location !== undefined) {
    farm.location = toFarmLocation(input.location);
  }

  await farm.save();

  return farm.toObject() as IFarm;
}

/**
 * Deactivate a farm without permanently deleting it.
 */
export async function deactivateFarm(
  farmId: Types.ObjectId,
  context: FarmServiceContext,
): Promise<IFarm> {
  await validateContext(context);

  const farm = await Farm.findOne({
    _id: farmId,
    farmerId: context.userId,
  });

  if (!farm) {
    throw new FarmServiceError("Farm not found", "FARM_NOT_FOUND");
  }

  if (farm.status === FarmStatus.INACTIVE) {
    throw new FarmServiceError(
      "Farm is already inactive",
      "FARM_ALREADY_INACTIVE",
    );
  }

  farm.status = FarmStatus.INACTIVE;

  await farm.save();

  return farm.toObject() as IFarm;
}
