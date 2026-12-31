import type { ISMSProvider, SendOTPInput, SendOTPResult } from "./sms.types.js";

class MockSMSProvider implements ISMSProvider {
  async sendOTP(input: SendOTPInput): Promise<SendOTPResult> {
    if (process.env.NODE_ENV !== "development") {
      throw new Error("Mock SMS provider cannot be used outside development");
    }

    console.log("\n========== FARM LAND MOCK SMS ==========");
    console.log(`Phone: ${input.phoneNumber}`);
    console.log(`OTP: ${input.otp}`);
    console.log(`Expires in: ${input.expiryMinutes} minutes`);
    console.log("=========================================\n");

    return {
      success: true,
      provider: "MOCK",
      messageId: `mock-${Date.now()}`,
    };
  }
}

export default new MockSMSProvider();
