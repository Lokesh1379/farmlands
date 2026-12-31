import { z } from "zod";

export const verifyEmailSchema = z.object({
  token: z
    .string()
    .min(1, "Verification token is required")
    .max(200, "Invalid verification token"),
});

export type VerifyEmailInput = z.infer<typeof verifyEmailSchema>;
