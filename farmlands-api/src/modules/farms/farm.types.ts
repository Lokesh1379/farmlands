import type { Types } from "mongoose";
import { z } from "zod";

// Farm ownership
export const FarmOwnershipType = {
  OWNED: "OWNED",
  LEASED: "LEASED",
  SHARED: "SHARED",
  CONTRACTED: "CONTRACTED",
  OTHER: "OTHER",
} as const;

export type FarmOwnershipType =
  (typeof FarmOwnershipType)[keyof typeof FarmOwnershipType];

// Land measurement units
export const FarmAreaUnit = {
  ACRE: "ACRE",
  HECTARE: "HECTARE",
  GUNTHA: "GUNTHA",
  CENT: "CENT",
} as const;

export type FarmAreaUnit = (typeof FarmAreaUnit)[keyof typeof FarmAreaUnit];

// Soil types
export const FarmSoilType = {
  ALLUVIAL: "ALLUVIAL",
  BLACK: "BLACK",
  RED: "RED",
  LATERITE: "LATERITE",
  DESERT: "DESERT",
  MOUNTAIN: "MOUNTAIN",
  CLAY: "CLAY",
  SANDY: "SANDY",
  LOAMY: "LOAMY",
  OTHER: "OTHER",
  UNKNOWN: "UNKNOWN",
} as const;

export type FarmSoilType = (typeof FarmSoilType)[keyof typeof FarmSoilType];

// Irrigation sources
export const FarmIrrigationSource = {
  RAINFED: "RAINFED",
  BOREWELL: "BOREWELL",
  OPEN_WELL: "OPEN_WELL",
  CANAL: "CANAL",
  RIVER: "RIVER",
  POND: "POND",
  DRIP: "DRIP",
  SPRINKLER: "SPRINKLER",
  OTHER: "OTHER",
} as const;

export type FarmIrrigationSource =
  (typeof FarmIrrigationSource)[keyof typeof FarmIrrigationSource];

// Farm status
export const FarmStatus = {
  ACTIVE: "ACTIVE",
  INACTIVE: "INACTIVE",
} as const;

export type FarmStatus = (typeof FarmStatus)[keyof typeof FarmStatus];

// Farm address
export interface IFarmAddress {
  village: string;
  city: string | null;
  district: string;
  state: string;
  postalCode: string | null;
  country: string;
}

// Farm location
export interface IFarmLocation {
  type: "Point";
  coordinates: [number, number]; // [longitude, latitude]
}

// Farm document
export interface IFarm {
  farmerId: Types.ObjectId;
  farmName: string;
  ownershipType: FarmOwnershipType;
  totalArea: number;
  areaUnit: FarmAreaUnit;
  soilType: FarmSoilType | null;
  irrigationSources: FarmIrrigationSource[];
  address: IFarmAddress;
  location: IFarmLocation | null;
  status: FarmStatus;
  createdAt: Date;
  updatedAt: Date;
}
const irrigationSourcesSchema = z
  .array(z.nativeEnum(FarmIrrigationSource))
  .max(9)
  .refine(
    (sources) => new Set(sources).size === sources.length,
    "Duplicate irrigation sources are not allowed",
  );
// Create farm validation
export const createFarmSchema = z
  .object({
    farmName: z.string().trim().min(2).max(100),

    ownershipType: z.nativeEnum(FarmOwnershipType),

    totalArea: z.number().positive().max(100000),

    areaUnit: z.nativeEnum(FarmAreaUnit),

    soilType: z.nativeEnum(FarmSoilType).nullable().optional(),
    irrigationSources: irrigationSourcesSchema.default([]),

    address: z
      .object({
        village: z.string().trim().min(1).max(100),
        city: z.string().trim().max(100).nullable().optional(),
        district: z.string().trim().min(1).max(100),
        state: z.string().trim().min(1).max(100),
        postalCode: z
          .string()
          .trim()
          .regex(/^[1-9][0-9]{5}$/, "Invalid Indian postal code")
          .nullable()
          .optional(),
        country: z.string().trim().min(1).max(100).default("India"),
      })
      .strict(),

    location: z
      .object({
        coordinates: z.tuple([
          z.number().min(-180).max(180),
          z.number().min(-90).max(90),
        ]),
      })
      .strict()
      .nullable()
      .optional(),
  })
  .strict();

// Update farm validation
export const updateFarmSchema = createFarmSchema
  .partial()
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one farm field must be provided",
  });

export type CreateFarmInput = z.infer<typeof createFarmSchema>;
export type UpdateFarmInput = z.infer<typeof updateFarmSchema>;
