import { normalizeLocale } from "../../../localization/locale.js";
import { msg91Provider } from "./msg91.provider.js";
import mockSmsProvider from "./mock-sms.provider.js";
import type { ISMSProvider, SendOTPInput, SendOTPResult } from "./sms.types.js";

function getSMSProvider(locale: string): ISMSProvider {
  const provider = process.env.SMS_PROVIDER;

  switch (provider) {
    case "MOCK":
      return mockSmsProvider;

    case "MSG91":
      if (!process.env.MSG91_AUTH_KEY || !process.env.MSG91_TEMPLATE_ID)
        throw new Error("Missing SMS credentials");
      return msg91Provider(
        process.env.MSG91_AUTH_KEY,
        process.env["MSG91_TEMPLATE_ID_" + locale.toUpperCase()]?.trim() || process.env.MSG91_TEMPLATE_ID,
      );

    default:
      throw new Error(`Unsupported SMS provider: ${provider}`);
  }
}

export async function sendOTPViaSMS(
  input: SendOTPInput,
): Promise<SendOTPResult> {
  const provider = getSMSProvider(normalizeLocale(input.locale));

  return provider.sendOTP(input);
}
