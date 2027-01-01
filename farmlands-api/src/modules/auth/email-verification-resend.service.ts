import UserProfile from "../user-profiles/user-profile.model.js";
import { normalizeLocale } from "../../localization/locale.js";
import User from "../users/user.model.js";
import { UserStatus } from "../users/user.types.js";

import AuthIdentity from "./auth-identity.model.js";
import { AuthProvider } from "./auth.types.js";

import { createEmailVerificationToken } from "./verification.service.js";
import { sendEmail } from "./email.service.js";
import { emailVerificationTemplate } from "./templates/email-verification.template.js";

import { env } from "../../config/env.js";
export type ResendEmailVerificationResult =
  | "EMAIL_NOT_REGISTERED"
  | "EMAIL_ALREADY_VERIFIED"
  | "EMAIL_SENT";

export async function resendEmailVerification(
  email: string,
): Promise<ResendEmailVerificationResult> {
  const normalizedEmail = email.trim().toLowerCase();

  const identity = await AuthIdentity.findOne({
    provider: AuthProvider.EMAIL_PASSWORD,
    providerSubject: normalizedEmail,
  });

  if (!identity) {
    return "EMAIL_NOT_REGISTERED";
  }

  if (identity.verifiedAt) {
    return "EMAIL_ALREADY_VERIFIED";
  }

  const user = await User.findOne({
    _id: identity.userId,
    status: UserStatus.PENDING_VERIFICATION,
    isEmailVerified: false,
  });
  if (!user) {
    return "EMAIL_ALREADY_VERIFIED";
  }

  const verification = await createEmailVerificationToken(user._id, {
    cooldownMs: 60 * 1000,
  });

  const verificationUrl = new URL("/verify-email", env.FRONTEND_URL);
  verificationUrl.searchParams.set("token", verification.token);
  const profile = await UserProfile.findOne({ userId: user._id }).select("preferredLanguage").lean();
  const locale = normalizeLocale(profile?.preferredLanguage);
  verificationUrl.searchParams.set("lang", locale);

  const emailContent = emailVerificationTemplate({
    firstName: user.firstName,
    verificationUrl: verificationUrl.toString(),
    expiresInMinutes: 15,
    locale,
  });

  await sendEmail({
    to: normalizedEmail,
    subject: emailContent.subject,
    html: emailContent.html,
    text: emailContent.text,
  });

  return "EMAIL_SENT";
}
