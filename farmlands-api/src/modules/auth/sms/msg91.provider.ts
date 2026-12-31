import type { ISMSProvider } from "./sms.types.js";
import { z } from "zod";

const accepted = z.object({
  type: z.literal("success"),
  message: z.string().min(1),
});

export function msg91Provider(
  authkey: string,
  templateId: string,
  send: typeof fetch = fetch,
): ISMSProvider {
  return {
    async sendOTP({ phoneNumber, otp }) {
      if (!/^\+[1-9]\d{7,14}$/.test(phoneNumber) || !/^\d{6}$/.test(otp)) {
        throw new Error("Invalid SMS input");
      }
      const response = await send("https://control.msg91.com/api/v5/flow", {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(8000),
        headers: {
          authkey,
          accept: "application/json",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          template_id: templateId,
          recipients: [{ mobiles: phoneNumber.slice(1), otp }],
        }),
      });
      if (!response.ok) throw new Error("SMS provider unavailable");
      const result = accepted.safeParse(
        await response.json().catch(() => null),
      );
      if (!result.success)
        throw new Error("SMS provider did not accept message");
      return {
        success: true,
        provider: "MSG91",
        messageId: result.data.message,
      };
    },
  };
}
