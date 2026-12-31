export interface SendOTPInput {
  phoneNumber: string;
  otp: string;
  expiryMinutes: number;
}

export interface SendOTPResult {
  success: boolean;
  provider: string;
  messageId?: string;
}

export interface ISMSProvider {
  sendOTP(input: SendOTPInput): Promise<SendOTPResult>;
}
