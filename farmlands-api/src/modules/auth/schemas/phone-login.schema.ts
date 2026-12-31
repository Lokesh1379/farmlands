import { Types } from "mongoose";
import { z } from "zod";

export const phoneLoginSchema = z.object({
  challengeId: z
    .string()
    .trim()
    .refine(
      (value) => Types.ObjectId.isValid(value),
      "Invalid OTP challenge ID",
    ),

  otp: z
    .string()
    .length(6, "OTP must contain exactly 6 digits")
    .regex(/^\d{6}$/, "OTP must contain only digits"),
});

export type PhoneLoginInput = z.infer<typeof phoneLoginSchema>;
