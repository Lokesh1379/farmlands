import { z } from "zod";

export const completeRegistrationSchema = z
  .object({
    registrationToken: z
      .string()
      .trim()
      .min(1, "Registration token is required"),

    firstName: z
      .string()
      .trim()
      .min(2, "First name must contain at least 2 characters")
      .max(50, "First name cannot exceed 50 characters"),

    lastName: z
      .string()
      .trim()
      .min(2, "Last name must contain at least 2 characters")
      .max(50, "Last name cannot exceed 50 characters"),

    role: z.enum(["FARMER", "CUSTOMER", "FACTORY", "EXPERT", "ORGANIZATION"]),

    preferredLanguage: z
      .string()
      .trim()
      .min(2, "Preferred language is required")
      .max(10, "Invalid language code")
      .default("en"),
  })
  .strict();

export type CompleteRegistrationInput = z.infer<
  typeof completeRegistrationSchema
>;
