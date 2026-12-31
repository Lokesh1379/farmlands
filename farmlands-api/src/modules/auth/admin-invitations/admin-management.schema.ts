import { z } from "zod";
import { AdminRole } from "../permissions/permission.types.js";

export const getAdministratorsSchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    search: z.string().trim().max(100).optional(),
    adminRole: z.nativeEnum(AdminRole).optional(),
  })
  .strict();

export type GetAdministratorsInput = z.infer<typeof getAdministratorsSchema>;
export const adminUserIdParamsSchema = z
  .object({
    userId: z.string().regex(/^[a-f\d]{24}$/i, "Invalid administrator ID"),
  })
  .strict();

export type AdminUserIdParams = z.infer<typeof adminUserIdParamsSchema>;
