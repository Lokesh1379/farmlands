import { z } from "zod";
import { AdminRole } from "../permissions/permission.types.js";

export const updateAdminRoleSchema = z
  .object({
    adminRole: z
      .nativeEnum(AdminRole)
      .refine((role) => role !== AdminRole.SUPER_ADMIN, {
        message: "SUPER_ADMIN cannot be assigned through role management",
      }),
  })
  .strict();

export type UpdateAdminRoleInput = z.infer<typeof updateAdminRoleSchema>;
