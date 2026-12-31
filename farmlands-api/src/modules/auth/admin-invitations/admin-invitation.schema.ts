import { z } from "zod";
import { AdminRole } from "../permissions/permission.types.js";

export const createAdminInvitationSchema = z
  .object({
    firstName: z.string().trim().min(2).max(50),

    lastName: z.string().trim().min(2).max(50),

    email: z
      .string()
      .trim()
      .email()
      .max(254)
      .transform((value) => value.toLowerCase()),

    adminRole: z
      .nativeEnum(AdminRole)
      .refine((role) => role !== AdminRole.SUPER_ADMIN, {
        message: "SUPER_ADMIN cannot be assigned through invitations",
      }),
  })
  .strict();

export type CreateAdminInvitationRequest = z.infer<
  typeof createAdminInvitationSchema
>;
