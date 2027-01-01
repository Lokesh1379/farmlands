import { localeSchema } from "../../../localization/locale.js";
import { z } from "zod";
import { UserRole } from "../../users/user.types.js";

const nameSchema = z
  .string()
  .trim()
  .min(2, "Must contain at least 2 characters")
  .max(50, "Cannot exceed 50 characters");

const emailSchema = z
  .string()
  .trim()
  .email("Please enter a valid email address")
  .max(254)
  .transform((value) => value.toLowerCase());

const phoneSchema = z
  .string()
  .trim()
  .regex(
    /^\+[1-9]\d{7,14}$/,
    "Phone number must use international format, e.g. +919876543210",
  );

const passwordSchema = z
  .string()
  .min(8, "Password must contain at least 8 characters")
  .max(128, "Password cannot exceed 128 characters")
  .regex(/[A-Z]/, "Password must contain an uppercase letter")
  .regex(/[a-z]/, "Password must contain a lowercase letter")
  .regex(/[0-9]/, "Password must contain a number");

const publicRoles = [
  UserRole.FARMER,
  UserRole.CUSTOMER,
  UserRole.FACTORY,
  UserRole.EXPERT,
  UserRole.ORGANIZATION,
] as const;

export const registerSchema = z
  .object({
    firstName: nameSchema,
    lastName: nameSchema,
    email: emailSchema.optional(),
    phone: phoneSchema.optional(),
    password: passwordSchema,
    role: z.enum(publicRoles),
    preferredLanguage: localeSchema.optional(),
  })
  .strict()
  .refine((data) => Boolean(data.email), {
    message: "Email is required for email/password registration",
    path: ["email"],
  });

export type RegisterInput = z.infer<typeof registerSchema>;
