import { z } from "zod";

export const phoneVerificationSendSchema = z
  .object({
    phone: z
      .string()
      .trim()
      .regex(/^\+[1-9]\d{7,14}$/, "Phone number must be in valid E.164 format"),
  })
  .strict();

export type PhoneVerificationSendInput = z.infer<
  typeof phoneVerificationSendSchema
>;
