import { createHmac, randomInt, timingSafeEqual } from "node:crypto";

const OTP_LENGTH = 6;
const OTP_EXPIRY_MINUTES = 5;
const OTP_MAX_ATTEMPTS = 5;
const OTP_RESEND_COOLDOWN_SECONDS = 60;
const OTP_MAX_RESENDS = 3;
function getOtpSecret(): string {
  const secret = process.env.OTP_HASH_SECRET;

  if (!secret) {
    throw new Error("OTP_HASH_SECRET is not configured");
  }

  return secret;
}

export function generateOTP(): string {
  return randomInt(0, 1_000_000).toString().padStart(OTP_LENGTH, "0");
}

export function hashOTP(
  destination: string,
  purpose: string,
  code: string,
): string {
  return createHmac("sha256", getOtpSecret())
    .update(`${destination}:${purpose}:${code}`)
    .digest("hex");
}

export function verifyOTP(
  destination: string,
  purpose: string,
  code: string,
  storedHash: string,
): boolean {
  // Validate submitted OTP format first.
  if (!new RegExp(`^\\d{${OTP_LENGTH}}$`).test(code)) {
    return false;
  }

  // Validate stored hash format.
  if (!/^[a-f0-9]{64}$/i.test(storedHash)) {
    return false;
  }

  const calculatedHash = hashOTP(destination, purpose, code);

  const calculatedBuffer = Buffer.from(calculatedHash, "hex");
  const storedBuffer = Buffer.from(storedHash, "hex");

  if (calculatedBuffer.length !== storedBuffer.length) {
    return false;
  }

  return timingSafeEqual(calculatedBuffer, storedBuffer);
}

export const OTP_CONFIG = {
  LENGTH: OTP_LENGTH,
  EXPIRY_MINUTES: OTP_EXPIRY_MINUTES,
  MAX_ATTEMPTS: OTP_MAX_ATTEMPTS,
  MAX_RESENDS: OTP_MAX_RESENDS,
  RESEND_COOLDOWN_SECONDS: OTP_RESEND_COOLDOWN_SECONDS,
} as const;
