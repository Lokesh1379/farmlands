import type { Types } from "mongoose";
import { z } from "zod";

// Crop categories
export const CropCategory = {
  CEREALS: "CEREALS",
  PULSES: "PULSES",
  OILSEEDS: "OILSEEDS",
  VEGETABLES: "VEGETABLES",
  FRUITS: "FRUITS",
  SPICES: "SPICES",
  FLOWERS: "FLOWERS",
  FIBER_CROPS: "FIBER_CROPS",
  PLANTATION_CROPS: "PLANTATION_CROPS",
  MEDICINAL_PLANTS: "MEDICINAL_PLANTS",
  OTHER: "OTHER",
} as const;

export type CropCategory = (typeof CropCategory)[keyof typeof CropCategory];

// Indian cropping seasons
export const CropSeason = {
  KHARIF: "KHARIF",
  RABI: "RABI",
  ZAID: "ZAID",
  YEAR_ROUND: "YEAR_ROUND",
} as const;

export type CropSeason = (typeof CropSeason)[keyof typeof CropSeason];

// Crop lifecycle status
export const CropStatus = {
  PLANNED: "PLANNED",
  SOWN: "SOWN",
  GROWING: "GROWING",
  HARVESTED: "HARVESTED",
  CANCELLED: "CANCELLED",
} as const;

export type CropStatus = (typeof CropStatus)[keyof typeof CropStatus];

// Crop area measurement
export const CropAreaUnit = {
  ACRE: "ACRE",
  HECTARE: "HECTARE",
  GUNTHA: "GUNTHA",
  CENT: "CENT",
} as const;

export type CropAreaUnit = (typeof CropAreaUnit)[keyof typeof CropAreaUnit];

// Crop document
export interface ICrop {
  farmerId: Types.ObjectId;
  farmId: Types.ObjectId;

  cropName: string;
  category: CropCategory;
  variety: string | null;

  season: CropSeason;

  cultivatedArea: number;
  areaUnit: CropAreaUnit;

  sowingDate: Date | null;
  expectedHarvestDate: Date | null;
  actualHarvestDate: Date | null;

  status: CropStatus;

  notes: string | null;

  createdAt: Date;
  updatedAt: Date;
}

// Date validation helper
const optionalDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must use YYYY-MM-DD format")
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);

    return (
      !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
    );
  }, "Invalid calendar date")
  .nullable()
  .optional();

// Create crop validation
export const createCropSchema = z
  .object({
    farmId: z.string().regex(/^[a-f\d]{24}$/i, "Invalid farm ID"),

    cropName: z.string().trim().min(2).max(100),

    category: z.nativeEnum(CropCategory),

    variety: z.string().trim().min(1).max(100).nullable().optional(),

    season: z.nativeEnum(CropSeason),

    cultivatedArea: z.number().positive().max(100000),

    areaUnit: z.nativeEnum(CropAreaUnit),

    sowingDate: optionalDateSchema,

    expectedHarvestDate: optionalDateSchema,

    notes: z.string().trim().max(1000).nullable().optional(),
  })
  .strict()
  .refine(
    (data) =>
      !data.sowingDate ||
      !data.expectedHarvestDate ||
      data.expectedHarvestDate >= data.sowingDate,
    {
      message: "Expected harvest date cannot be before sowing date",
      path: ["expectedHarvestDate"],
    },
  );

// Update crop validation
export const updateCropSchema = z
  .object({
    cropName: z.string().trim().min(2).max(100).optional(),

    category: z.nativeEnum(CropCategory).optional(),

    variety: z.string().trim().min(1).max(100).nullable().optional(),

    season: z.nativeEnum(CropSeason).optional(),

    cultivatedArea: z.number().positive().max(100000).optional(),

    areaUnit: z.nativeEnum(CropAreaUnit).optional(),

    sowingDate: optionalDateSchema,

    expectedHarvestDate: optionalDateSchema,

    actualHarvestDate: optionalDateSchema,

    notes: z.string().trim().max(1000).nullable().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one crop field must be provided",
  });

export type CreateCropInput = z.infer<typeof createCropSchema>;
export type UpdateCropInput = z.infer<typeof updateCropSchema>;
