import { Types } from "mongoose";

import User from "../users/user.model.js";
import Farm from "../farms/farm.model.js";
import { FarmStatus } from "../farms/farm.types.js";

import Crop from "./crop.model.js";

import {
  CropStatus,
  type ICrop,
  type CreateCropInput,
  type UpdateCropInput,
} from "./crop.types.js";

export class CropServiceError extends Error {
  constructor(
    message: string,
    public readonly code: string,
  ) {
    super(message);
    this.name = "CropServiceError";
  }
}

export interface CropServiceContext {
  userId: Types.ObjectId;
  role: string;
}

type CropStatusInput = (typeof CropStatus)[keyof typeof CropStatus];

function toDate(value: string | null | undefined): Date | null {
  if (value === undefined || value === null) return null;
  return new Date(`${value}T00:00:00.000Z`);
}

function toDateString(value: Date | null): string | null {
  return value ? value.toISOString().slice(0, 10) : null;
}

/**
 * Validate the authenticated farmer's account.
 */
async function validateFarmer(context: CropServiceContext): Promise<void> {
  if (context.role !== "FARMER") {
    throw new CropServiceError(
      "Only farmers can manage crops",
      "FARMER_ACCESS_REQUIRED",
    );
  }

  const user = await User.findById(context.userId).select("role status").lean();

  if (!user) {
    throw new CropServiceError("User not found", "USER_NOT_FOUND");
  }

  if (user.role !== "FARMER") {
    throw new CropServiceError(
      "Only farmers can manage crops",
      "FARMER_ACCESS_REQUIRED",
    );
  }

  if (user.status !== "ACTIVE") {
    throw new CropServiceError(
      "Your account is not active",
      "ACCOUNT_NOT_ACTIVE",
    );
  }
}

/**
 * Ensure the farm belongs to this farmer and is active.
 */
async function validateFarmOwnership(
  farmId: Types.ObjectId,
  farmerId: Types.ObjectId,
): Promise<void> {
  const farm = await Farm.findOne({
    _id: farmId,
    farmerId,
  })
    .select("status")
    .lean();

  if (!farm) {
    throw new CropServiceError("Farm not found", "FARM_NOT_FOUND");
  }

  if (farm.status !== FarmStatus.ACTIVE) {
    throw new CropServiceError(
      "Crops cannot be managed under an inactive farm",
      "FARM_INACTIVE",
    );
  }
}

/**
 * Validate date relationships.
 */
function validateCropDates(
  sowingDate: Date | null,
  expectedHarvestDate: Date | null,
  actualHarvestDate: Date | null,
): void {
  if (sowingDate && expectedHarvestDate && expectedHarvestDate < sowingDate) {
    throw new CropServiceError(
      "Expected harvest date cannot be before sowing date",
      "INVALID_HARVEST_DATE",
    );
  }

  if (sowingDate && actualHarvestDate && actualHarvestDate < sowingDate) {
    throw new CropServiceError(
      "Actual harvest date cannot be before sowing date",
      "INVALID_ACTUAL_HARVEST_DATE",
    );
  }
}

/**
 * Create a crop under one of the farmer's active farms.
 */
export async function createCrop(
  input: CreateCropInput,
  context: CropServiceContext,
): Promise<ICrop> {
  await validateFarmer(context);

  const farmId = new Types.ObjectId(input.farmId);

  await validateFarmOwnership(farmId, context.userId);

  const sowingDate = toDate(input.sowingDate);
  const expectedHarvestDate = toDate(input.expectedHarvestDate);

  validateCropDates(sowingDate, expectedHarvestDate, null);

  const crop = await Crop.create({
    farmerId: context.userId,
    farmId,
    cropName: input.cropName,
    category: input.category,
    variety: input.variety ?? null,
    season: input.season,
    cultivatedArea: input.cultivatedArea,
    areaUnit: input.areaUnit,
    sowingDate,
    expectedHarvestDate,
    actualHarvestDate: null,
    notes: input.notes ?? null,
    status: CropStatus.PLANNED,
  });

  return crop.toObject() as ICrop;
}

/**
 * Get all crops belonging to the current farmer.
 */
export async function getMyCrops(
  context: CropServiceContext,
  farmId?: Types.ObjectId,
): Promise<ICrop[]> {
  await validateFarmer(context);

  if (farmId) {
    await validateFarmOwnership(farmId, context.userId);
  }

  const query: {
    farmerId: Types.ObjectId;
    farmId?: Types.ObjectId;
  } = {
    farmerId: context.userId,
  };

  if (farmId) {
    query.farmId = farmId;
  }

  const crops = await Crop.find(query).sort({ createdAt: -1 }).lean();

  return crops as ICrop[];
}

/**
 * Get one crop belonging to the current farmer.
 */
export async function getCropById(
  cropId: Types.ObjectId,
  context: CropServiceContext,
): Promise<ICrop> {
  await validateFarmer(context);

  const crop = await Crop.findOne({
    _id: cropId,
    farmerId: context.userId,
  }).lean();

  if (!crop) {
    throw new CropServiceError("Crop not found", "CROP_NOT_FOUND");
  }

  return crop as ICrop;
}

/**
 * Update crop details.
 * Farm and farmer ownership cannot be changed.
 */
export async function updateCrop(
  cropId: Types.ObjectId,
  input: UpdateCropInput,
  context: CropServiceContext,
): Promise<ICrop> {
  await validateFarmer(context);

  const crop = await Crop.findOne({
    _id: cropId,
    farmerId: context.userId,
  });

  if (!crop) {
    throw new CropServiceError("Crop not found", "CROP_NOT_FOUND");
  }

  if (
    crop.status === CropStatus.HARVESTED ||
    crop.status === CropStatus.CANCELLED
  ) {
    throw new CropServiceError(
      "Completed or cancelled crops cannot be edited",
      "CROP_NOT_EDITABLE",
    );
  }

  const nextSowingDate =
    input.sowingDate !== undefined ? toDate(input.sowingDate) : crop.sowingDate;

  const nextExpectedHarvestDate =
    input.expectedHarvestDate !== undefined
      ? toDate(input.expectedHarvestDate)
      : crop.expectedHarvestDate;

  const nextActualHarvestDate =
    input.actualHarvestDate !== undefined
      ? toDate(input.actualHarvestDate)
      : crop.actualHarvestDate;

  validateCropDates(
    nextSowingDate,
    nextExpectedHarvestDate,
    nextActualHarvestDate,
  );

  if (input.cropName !== undefined) {
    crop.cropName = input.cropName;
  }

  if (input.category !== undefined) {
    crop.category = input.category;
  }

  if (input.variety !== undefined) {
    crop.variety = input.variety;
  }

  if (input.season !== undefined) {
    crop.season = input.season;
  }

  if (input.cultivatedArea !== undefined) {
    crop.cultivatedArea = input.cultivatedArea;
  }

  if (input.areaUnit !== undefined) {
    crop.areaUnit = input.areaUnit;
  }

  if (input.sowingDate !== undefined) {
    crop.sowingDate = nextSowingDate;
  }

  if (input.expectedHarvestDate !== undefined) {
    crop.expectedHarvestDate = nextExpectedHarvestDate;
  }

  if (input.actualHarvestDate !== undefined) {
    crop.actualHarvestDate = nextActualHarvestDate;
  }

  if (input.notes !== undefined) {
    crop.notes = input.notes;
  }

  await crop.save();

  return crop.toObject() as ICrop;
}

/**
 * Change crop lifecycle status.
 */
export async function updateCropStatus(
  cropId: Types.ObjectId,
  nextStatus: CropStatusInput,
  context: CropServiceContext,
): Promise<ICrop> {
  await validateFarmer(context);

  const crop = await Crop.findOne({
    _id: cropId,
    farmerId: context.userId,
  });

  if (!crop) {
    throw new CropServiceError("Crop not found", "CROP_NOT_FOUND");
  }

  const allowedTransitions: Record<CropStatus, CropStatus[]> = {
    [CropStatus.PLANNED]: [CropStatus.SOWN, CropStatus.CANCELLED],
    [CropStatus.SOWN]: [
      CropStatus.GROWING,
      CropStatus.HARVESTED,
      CropStatus.CANCELLED,
    ],
    [CropStatus.GROWING]: [CropStatus.HARVESTED, CropStatus.CANCELLED],
    [CropStatus.HARVESTED]: [],
    [CropStatus.CANCELLED]: [],
  };

  if (!allowedTransitions[crop.status].includes(nextStatus)) {
    throw new CropServiceError(
      `Cannot change crop status from ${crop.status} to ${nextStatus}`,
      "INVALID_CROP_STATUS_TRANSITION",
    );
  }

  if (nextStatus === CropStatus.HARVESTED) {
    if (!crop.actualHarvestDate) {
      throw new CropServiceError(
        "Set the actual harvest date before marking the crop as harvested",
        "ACTUAL_HARVEST_DATE_REQUIRED",
      );
    }

    if (crop.sowingDate && crop.actualHarvestDate < crop.sowingDate) {
      throw new CropServiceError(
        "Actual harvest date cannot be before sowing date",
        "INVALID_ACTUAL_HARVEST_DATE",
      );
    }
  }

  crop.status = nextStatus;

  await crop.save();

  return crop.toObject() as ICrop;
}
