import { localeSchema } from "../../../localization/locale.js";
import { z } from "zod";

import { UserRole } from "../../users/user.types.js";

const publicRoles = [
  UserRole.FARMER,
  UserRole.CUSTOMER,
  UserRole.FACTORY,
  UserRole.EXPERT,
  UserRole.ORGANIZATION,
] as const;

export const googleLoginSchema = z
  .object({
    idToken: z.string().min(1).max(10000),
    role: z.enum(publicRoles).optional(),
    preferredLanguage: localeSchema.optional(),
  })
  .strict();

export type GoogleLoginInput = z.infer<typeof googleLoginSchema>;
