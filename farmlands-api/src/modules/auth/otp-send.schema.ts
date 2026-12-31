import { z } from "zod";
import { OTPPurpose } from "./otp-challenge.types.js";

export const sendOTPSchema = z.object({
  phone: z
    .string()
    .trim()
    .regex(/^\+[1-9]\d{7,14}$/, "Phone number must be in valid E.164 format"),

  purpose: z.nativeEnum(OTPPurpose),
});

export type SendOTPInput = z.infer<typeof sendOTPSchema>;
