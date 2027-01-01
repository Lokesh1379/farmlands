import { z } from "zod";

export const supportedLocales = ["en", "te", "hi", "ta", "ml"] as const;
export const localeSchema = z.enum(supportedLocales);
export type Locale = z.infer<typeof localeSchema>;

// Unsupported/legacy values must fall back rather than break existing accounts.
export function normalizeLocale(value: unknown): Locale {
  if (typeof value !== "string") return "en";
  const parsed = localeSchema.safeParse(value.trim().toLowerCase());
  return parsed.success ? parsed.data : "en";
}
