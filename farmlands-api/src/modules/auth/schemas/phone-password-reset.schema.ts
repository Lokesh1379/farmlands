import { z } from "zod";

export const phonePasswordResetSchema = z.object({
  challengeId: z.string().trim().min(1, "Challenge ID is required"),

  otp: z
    .string()
    .length(6, "OTP must contain exactly 6 digits")
    .regex(/^\d{6}$/, "OTP must contain only digits"),
});

export type PhonePasswordResetInput = z.infer<typeof phonePasswordResetSchema>;
