import { normalizeLocale, type Locale } from "../../localization/locale.js";
import { Types } from "mongoose";

import { sendOTPViaSMS } from "./sms/sms.service.js";
import OTPChallenge from "./otp-challenge.model.js";
import { OTPPurpose, type IOTPChallenge } from "./otp-challenge.types.js";
import { consumeOTPRateLimit } from "./otp-rate-limit.service.js";
import { generateOTP, hashOTP, verifyOTP, OTP_CONFIG } from "./otp.service.js";

const OTP_EXPIRY_MS = OTP_CONFIG.EXPIRY_MINUTES * 60 * 1000;

const OTP_RESEND_COOLDOWN_MS = OTP_CONFIG.RESEND_COOLDOWN_SECONDS * 1000;

export class OTPServiceError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "OTPServiceError";
  }
}

interface CreateOTPInput {
  destination: string;
  purpose: OTPPurpose;
  userId?: Types.ObjectId;
  locale?: Locale;
}

interface OTPChallengeResult {
  challengeId: string;
  otp: string;
  expiresAt: Date;
}

function createOTPHash(
  destination: string,
  purpose: OTPPurpose,
  otp: string,
): string {
  return hashOTP(destination, purpose, otp);
}

function getRemainingCooldown(lastSentAt: Date): number {
  const elapsed = Date.now() - lastSentAt.getTime();

  return Math.max(0, OTP_RESEND_COOLDOWN_MS - elapsed);
}

/**
 * Create a new OTP challenge.
 */
export async function createOTPChallenge(
  input: CreateOTPInput,
): Promise<OTPChallengeResult> {
  if (input.purpose === OTPPurpose.VERIFY_PHONE && !input.userId) {
    throw new OTPServiceError(
      "OTP_USER_REQUIRED",
      "Authenticated user is required for phone verification",
    );
  }

  const now = new Date();
  const rateLimitAllowed = await consumeOTPRateLimit(input.destination);

  if (!rateLimitAllowed) {
    throw new OTPServiceError(
      "OTP_RATE_LIMIT_EXCEEDED",
      "Too many OTP requests. Please try again later.",
    );
  }
  const existingChallenge = await OTPChallenge.findOne({
    destination: input.destination,
    purpose: input.purpose,
    userId: input.userId ?? null,
    consumedAt: null,
  }).sort({ createdAt: -1 });

  if (existingChallenge) {
    if (existingChallenge.expiresAt > now) {
      const remainingCooldown = getRemainingCooldown(
        existingChallenge.lastSentAt,
      );

      if (remainingCooldown > 0) {
        throw new OTPServiceError(
          "OTP_RESEND_COOLDOWN",
          `Please wait ${Math.ceil(remainingCooldown / 1000)} seconds before requesting another OTP`,
        );
      }
    }

    const consumedChallenge = await OTPChallenge.findOneAndUpdate(
      {
        _id: existingChallenge._id,
        consumedAt: null,
        lastSentAt: existingChallenge.lastSentAt,
      },
      {
        $set: {
          consumedAt: now,
        },
      },
      {
        returnDocument: "after",
      },
    );

    if (!consumedChallenge) {
      throw new OTPServiceError(
        "OTP_RESEND_COOLDOWN",
        "An OTP request is already being processed. Please try again shortly.",
      );
    }
  }

  const otp = generateOTP();

  const expiresAt = new Date(now.getTime() + OTP_EXPIRY_MS);

  let challenge;

  try {
    challenge = await OTPChallenge.create({
      destination: input.destination,
      purpose: input.purpose,
      userId: input.userId ?? null,
      locale: normalizeLocale(input.locale),
      codeHash: createOTPHash(input.destination, input.purpose, otp),
      expiresAt,
      attempts: 0,
      maxAttempts: OTP_CONFIG.MAX_ATTEMPTS,
      resendCount: 0,
      lastSentAt: now,
      consumedAt: null,
    });
  } catch (error) {
    const isDuplicateKey =
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === 11000;

    if (isDuplicateKey) {
      throw new OTPServiceError(
        "OTP_RESEND_COOLDOWN",
        "An OTP request is already being processed. Please try again shortly.",
      );
    }

    throw error;
  }

  // Send OTP through SMS provider.
  try {
    await sendOTPViaSMS({
      phoneNumber: challenge.destination,
      locale: normalizeLocale(challenge.locale),
      otp,
      expiryMinutes: OTP_CONFIG.EXPIRY_MINUTES,
    });
  } catch (error) {
    // Invalidate the challenge if SMS delivery fails.
    await OTPChallenge.updateOne(
      {
        _id: challenge._id,
        consumedAt: null,
      },
      {
        $set: {
          consumedAt: new Date(),
        },
      },
    );

    throw error;
  }

  return {
    challengeId: challenge.id,
    otp,
    expiresAt: challenge.expiresAt,
  };
}

/**
 * Resend OTP for an existing challenge.
 */

/**
 * Resend OTP for an existing challenge.
 */
interface ResendOTPOptions {
  expectedUserId?: Types.ObjectId;
  expectedPurpose?: OTPPurpose;
}

export async function resendOTPChallenge(
  challengeId: string,
  options: ResendOTPOptions = {},
): Promise<OTPChallengeResult> {
  const challenge = await OTPChallenge.findById(challengeId);

  if (
    !challenge ||
    challenge.consumedAt ||
    (options.expectedPurpose &&
      challenge.purpose !== options.expectedPurpose) ||
    (options.expectedUserId &&
      (!challenge.userId || !challenge.userId.equals(options.expectedUserId)))
  ) {
    throw new OTPServiceError(
      "OTP_CHALLENGE_NOT_FOUND",
      "OTP challenge not found or unavailable",
    );
  }

  const now = new Date();

  if (challenge.expiresAt <= now) {
    await OTPChallenge.updateOne(
      {
        _id: challenge._id,
        consumedAt: null,
      },
      {
        $set: { consumedAt: now },
      },
    );

    throw new OTPServiceError(
      "OTP_EXPIRED",
      "OTP has expired. Please request a new OTP",
    );
  }
  if (challenge.resendCount >= OTP_CONFIG.MAX_RESENDS) {
    throw new OTPServiceError(
      "OTP_MAX_RESENDS",
      "Maximum OTP resend limit exceeded. Please request a new OTP.",
    );
  }
  const remainingCooldown = getRemainingCooldown(challenge.lastSentAt);

  if (remainingCooldown > 0) {
    throw new OTPServiceError(
      "OTP_RESEND_COOLDOWN",
      `Please wait ${Math.ceil(remainingCooldown / 1000)} seconds before resending OTP`,
    );
  }

  const rateLimitAllowed = await consumeOTPRateLimit(challenge.destination);

  if (!rateLimitAllowed) {
    throw new OTPServiceError(
      "OTP_RATE_LIMIT_EXCEEDED",
      "Too many OTP requests. Please try again later.",
    );
  }

  const otp = generateOTP();
  const expiresAt = new Date(now.getTime() + OTP_EXPIRY_MS);

  const updatedChallenge = await OTPChallenge.findOneAndUpdate(
    {
      _id: challenge._id,
      consumedAt: null,
      attempts: challenge.attempts,
      lastSentAt: challenge.lastSentAt,
      expiresAt: { $gt: now },
      ...(options.expectedPurpose ? { purpose: options.expectedPurpose } : {}),
      ...(options.expectedUserId ? { userId: options.expectedUserId } : {}),
    },
    {
      $set: {
        codeHash: createOTPHash(challenge.destination, challenge.purpose, otp),
        expiresAt,
        attempts: 0,
        lastSentAt: now,
      },
      $inc: {
        resendCount: 1,
      },
    },
    {
      returnDocument: "after",
      runValidators: true,
    },
  );

  if (!updatedChallenge) {
    throw new OTPServiceError(
      "OTP_CHALLENGE_UPDATE_FAILED",
      "Unable to resend OTP. Please try again",
    );
  }

  try {
    await sendOTPViaSMS({
      phoneNumber: updatedChallenge.destination,
      locale: normalizeLocale(updatedChallenge.locale),
      otp,
      expiryMinutes: OTP_CONFIG.EXPIRY_MINUTES,
    });
  } catch (error) {
    await OTPChallenge.updateOne(
      {
        _id: updatedChallenge._id,
        consumedAt: null,
        lastSentAt: now,
      },
      {
        $set: { consumedAt: new Date() },
      },
    );

    throw error;
  }

  return {
    challengeId: updatedChallenge.id,
    otp,
    expiresAt: updatedChallenge.expiresAt,
  };
}

/**
 * Verify an OTP challenge.
 */
export async function verifyOTPChallenge(
  challengeId: string,
  submittedOTP: string,
  expectedPurpose?: OTPPurpose,
  expectedUserId?: Types.ObjectId,
): Promise<{
  verified: true;
  destination: string;
  purpose: OTPPurpose;
}> {
  const challenge =
    await OTPChallenge.findById(challengeId).select("+codeHash");

  if (!challenge || challenge.consumedAt) {
    throw new OTPServiceError("OTP_INVALID", "Invalid or already used OTP");
  }
  if (expectedPurpose && challenge.purpose !== expectedPurpose) {
    throw new OTPServiceError("OTP_INVALID", "Invalid or already used OTP");
  }
  if (
    expectedUserId &&
    (!challenge.userId || !challenge.userId.equals(expectedUserId))
  ) {
    throw new OTPServiceError("OTP_INVALID", "Invalid or already used OTP");
  }
  const now = new Date();

  if (challenge.expiresAt <= now) {
    const expired = await OTPChallenge.updateOne(
      {
        _id: challenge._id,
        consumedAt: null,
        expiresAt: { $lte: now },
      },
      {
        $set: { consumedAt: now },
      },
    );

    if (expired.modifiedCount !== 1) {
      throw new OTPServiceError(
        "OTP_INVALID",
        "OTP challenge is no longer valid",
      );
    }

    throw new OTPServiceError("OTP_EXPIRED", "OTP has expired");
  }

  if (challenge.attempts >= challenge.maxAttempts) {
    throw new OTPServiceError(
      "OTP_MAX_ATTEMPTS",
      "Maximum OTP verification attempts exceeded",
    );
  }

  const isValid = verifyOTP(
    challenge.destination,
    challenge.purpose,
    submittedOTP,
    challenge.codeHash,
  );

  if (!isValid) {
    const nextAttempts = challenge.attempts + 1;

    const update = await OTPChallenge.updateOne(
      {
        _id: challenge._id,
        consumedAt: null,
        attempts: challenge.attempts,
        expiresAt: { $gt: now },
      },
      {
        $inc: { attempts: 1 },
        ...(nextAttempts >= challenge.maxAttempts
          ? { $set: { consumedAt: now } }
          : {}),
      },
    );

    if (update.modifiedCount !== 1) {
      throw new OTPServiceError(
        "OTP_INVALID",
        "OTP challenge is no longer valid",
      );
    }

    throw new OTPServiceError(
      nextAttempts >= challenge.maxAttempts
        ? "OTP_MAX_ATTEMPTS"
        : "OTP_INVALID",
      nextAttempts >= challenge.maxAttempts
        ? "Maximum OTP verification attempts exceeded"
        : "Incorrect OTP",
    );
  }

  // Ensure authenticated phone-verification challenges
  // belong to the currently authenticated user.

  const consumed = await OTPChallenge.updateOne(
    {
      _id: challenge._id,
      consumedAt: null,
      attempts: challenge.attempts,
      expiresAt: { $gt: now },
    },
    {
      $set: { consumedAt: now },
    },
  );

  if (consumed.modifiedCount !== 1) {
    throw new OTPServiceError(
      "OTP_INVALID",
      "OTP challenge is no longer valid",
    );
  }

  return {
    verified: true,
    destination: challenge.destination,
    purpose: challenge.purpose,
  };
}
