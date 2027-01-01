import "dotenv/config";

import { z } from "zod";
import { isIP } from "node:net";

const envSchema = z
  .object({
    OTP_HASH_SECRET: z.string().min(32),
    SMS_PROVIDER: z.enum(["MOCK", "MSG91", "DISABLED"]),
    MSG91_AUTH_KEY: z.string().optional(),
    MSG91_TEMPLATE_ID: z.string().optional(),
    NODE_ENV: z
      .enum(["development", "production", "test"])
      .default("development"),

    TRUSTED_PROXY_IP: z.string().trim()
      .refine((value) => value === "" || isIP(value) !== 0, "Use a single trusted proxy IP address")
      .default(""),
    HOST: z.string().trim().min(1).default("0.0.0.0"),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),

    FRONTEND_URL: z.url().default("http://localhost:3000"),
    GOOGLE_CLIENT_ID: z.string().min(1, "Google Client ID is required"),
    SMTP_HOST: z.string().min(1, "SMTP host is required"),
    SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
    SMTP_SECURE: z
      .enum(["true", "false"])
      .default("false")
      .transform((value) => value === "true"),
    SMTP_USER: z.string().min(1, "SMTP username is required"),
    SMTP_PASSWORD: z.string().min(1, "SMTP password is required"),
    SMTP_FROM_NAME: z.string().min(1).default("FarmLand"),
    SMTP_FROM_EMAIL: z.string().email("Invalid sender email"),

    MONGODB_URI: z
      .string()
      .min(1, "MongoDB connection string is required")
      .refine(
        (value) =>
          value.startsWith("mongodb://") || value.startsWith("mongodb+srv://"),
        "Invalid MongoDB connection string",
      ),
  })
  .refine(
    (v) =>
      v.NODE_ENV !== "production" ||
      (v.SMS_PROVIDER === "MSG91" && v.FRONTEND_URL.startsWith("https://")),
    "Production requires HTTPS and MSG91",
  )
  .refine(
    (v) =>
      v.SMS_PROVIDER !== "MSG91" ||
      Boolean(v.MSG91_AUTH_KEY?.trim() && v.MSG91_TEMPLATE_ID?.trim()),
    "MSG91 credentials required",
  );

// Existing accounts and market data can be used locally without delivery vendors.
const settings = { ...process.env };
if (settings.NODE_ENV === "development") {
  settings.SMS_PROVIDER ||= "DISABLED";
  settings.GOOGLE_CLIENT_ID ||= "disabled";
  if (
    !settings.SMTP_HOST ||
    !settings.SMTP_USER ||
    !settings.SMTP_PASSWORD ||
    !settings.SMTP_FROM_EMAIL
  ) {
    Object.assign(settings, {
      SMTP_HOST: "disabled",
      SMTP_USER: "disabled",
      SMTP_PASSWORD: "disabled",
      SMTP_FROM_EMAIL: "disabled@example.invalid",
    });
  }
}
const parsedEnv = envSchema.safeParse(settings);

if (!parsedEnv.success) {
  console.error(
    "Invalid environment configuration:",
    z.treeifyError(parsedEnv.error),
  );

  process.exit(1);
}

export const env = Object.freeze(parsedEnv.data);
