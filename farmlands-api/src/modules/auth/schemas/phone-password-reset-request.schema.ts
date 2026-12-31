import { z } from "zod";

export const phonePasswordResetRequestSchema = z.object({
  phone: z
    .string()
    .trim()
    .regex(
      /^\+[1-9]\d{7,14}$/,
      "Please enter a valid phone number in E.164 format",
    ),
});

export type PhonePasswordResetRequestInput = z.infer<
  typeof phonePasswordResetRequestSchema
>;
