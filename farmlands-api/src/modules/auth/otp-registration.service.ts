import { OTPPurpose } from "./otp-challenge.types.js";

import { verifyOTPChallenge } from "./otp-challenge.service.js";

import { createRegistrationToken } from "./registration-token.service.js";

export async function verifyRegistrationOTP(challengeId: string, otp: string) {
  const verification = await verifyOTPChallenge(
    challengeId,
    otp,
    OTPPurpose.REGISTER,
  );

  const registrationToken = await createRegistrationToken(
    verification.destination,
  );

  return {
    verified: true,
    registrationToken: registrationToken.token,
    expiresAt: registrationToken.expiresAt,
  };
}
