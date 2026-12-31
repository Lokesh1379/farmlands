import { z } from "zod";
import { Types } from "mongoose";

export const otpResendSchema = z
  .object({
    challengeId: z
      .string()
      .trim()
      .refine(
        (value) => Types.ObjectId.isValid(value),
        "Invalid OTP challenge ID",
      ),
  })
  .strict();

export type OTPResendInput = z.infer<typeof otpResendSchema>;
