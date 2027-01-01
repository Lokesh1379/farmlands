import { accountEmailTemplate } from "./account-email.template.js";

export function emailVerificationTemplate(input: {
  firstName: string;
  verificationUrl: string;
  expiresInMinutes: number;
  locale?: unknown;
}) {
  return accountEmailTemplate({
    kind: "verify",
    firstName: input.firstName,
    url: input.verificationUrl,
    expiresInMinutes: input.expiresInMinutes,
    locale: input.locale,
  });
}
