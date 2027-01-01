import { localeSchema } from "../../../localization/locale.js";
import { z } from "zod";

const optionalNullableString = (maxLength: number) =>
  z.string().trim().max(maxLength).nullable().optional();

export const updateUserProfileSchema = z
  .object({
    firstName: z.string().trim().min(2).max(50).optional(),

    lastName: z.string().trim().min(1).max(50).optional(),

    displayName: z.string().trim().min(2).max(100).optional(),

    avatarUrl: z.string().trim().url().max(2048).nullable().optional(),

    dateOfBirth: z.string().datetime({ offset: true }).nullable().optional(),

    gender: optionalNullableString(30),

    preferredLanguage: localeSchema.optional(),

    address: z
      .object({
        addressLine1: optionalNullableString(150),
        addressLine2: optionalNullableString(150),
        village: optionalNullableString(100),
        city: optionalNullableString(100),
        district: optionalNullableString(100),
        state: optionalNullableString(100),
        postalCode: optionalNullableString(20),
        country: z.string().trim().min(1).max(100).optional(),
      })
      .strict()
      .optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one profile field must be provided",
  });

export type UpdateUserProfileInput = z.infer<typeof updateUserProfileSchema>;

export const updateUserProfileLocationSchema = z
  .object({
    coordinates: z.tuple([
      z.number().min(-180).max(180),
      z.number().min(-90).max(90),
    ]),
  })
  .strict();

export type UpdateUserProfileLocationInput = z.infer<
  typeof updateUserProfileLocationSchema
>;
