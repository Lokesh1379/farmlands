import { z } from "zod";

export const linkGoogleAccountSchema = z.object({
  idToken: z.string().min(1).max(10000),
});

export type LinkGoogleAccountInput = z.infer<typeof linkGoogleAccountSchema>;
