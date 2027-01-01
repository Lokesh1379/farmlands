import { ApiError } from "./api";
import { useLocale, translate } from "./i18n";
import type { Locale } from "./i18n";

const codeKeys: Record<string, string> = {
  INVALID_CREDENTIALS: "Invalid email, phone number or password.",
  ACCOUNT_NOT_ACTIVE: "Your account is not active.",
  OTP_INVALID: "Invalid or expired verification code.",
  OTP_EXPIRED: "Invalid or expired verification code.",
  OTP_RESEND_COOLDOWN: "Please wait before requesting another code.",
  OTP_RATE_LIMIT_EXCEEDED: "Too many requests. Please try again shortly.",
  VALIDATION_ERROR: "Please check the information you entered.",
  PHONE_ALREADY_REGISTERED:
    "This phone number is already linked to another account.",
  PHONE_ALREADY_VERIFIED: "This phone number is already verified.",
};

export function errorMessage(error: unknown, locale: Locale): string {
  if (!(error instanceof ApiError))
    return error instanceof Error
      ? translate(error.message, locale)
      : translate("Something went wrong. Please try again.", locale);
  if (locale === "en") return error.message;
  const exact = translate(error.message, locale);
  if (exact !== error.message) return exact;
  if (error.code && Object.hasOwn(codeKeys, error.code))
    return translate(codeKeys[error.code], locale);
  if (error.validation)
    return translate("Please check the information you entered.", locale);
  const key =
    error.status === 0 || error.status >= 500
      ? "Could not reach FarmLand. Please try again."
      : error.status === 401
        ? "Authentication required"
        : error.status === 403
          ? "You do not have permission to do this."
          : error.status === 404
            ? "The requested item could not be found."
            : error.status === 409
              ? "This change conflicts with existing information."
              : error.status === 429
                ? "Too many requests. Please try again shortly."
                : "Something went wrong. Please try again.";
  return translate(key, locale);
}

export function useErrorMessage() {
  const { locale } = useLocale();
  return (error: unknown) => errorMessage(error, locale);
}
