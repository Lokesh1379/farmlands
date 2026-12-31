import mongoose, { Types } from "mongoose";

import User from "../users/user.model.js";
import { UserStatus } from "../users/user.types.js";

import AuthIdentity from "./auth-identity.model.js";
import { AuthProvider } from "./auth.types.js";
import { createAuditLog } from "../audit/audit.service.js";
import { AuditAction, AuditStatus } from "../audit/audit.types.js";
import {
  verifyOTPChallenge,
  OTPServiceError,
} from "./otp-challenge.service.js";

import { OTPPurpose } from "./otp-challenge.types.js";

interface VerifyPhoneInput {
  userId: Types.ObjectId;
  challengeId: string;
  otp: string;
  ipAddress?: string;
  userAgent?: string | null;
}
export class PhoneVerificationError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "PhoneVerificationError";
  }
}

export async function verifyAndLinkPhone(input: VerifyPhoneInput) {
  // 1. Verify OTP and consume the challenge.
  const verification = await verifyOTPChallenge(
    input.challengeId,
    input.otp,
    OTPPurpose.VERIFY_PHONE,
    input.userId,
  );

  const phone = verification.destination;
  const mongoSession = await mongoose.startSession();

  try {
    let result:
      | {
          phone: string;
          isPhoneVerified: boolean;
        }
      | undefined;

    await mongoSession.withTransaction(async () => {
      result = undefined;
      // 2. Find the existing authenticated account.
      const user = await User.findById(input.userId).session(mongoSession);

      if (!user) {
        throw new PhoneVerificationError(
          "USER_NOT_FOUND",
          "FarmLand account not found",
        );
      }

      if (user.status !== UserStatus.ACTIVE) {
        throw new PhoneVerificationError(
          "ACCOUNT_NOT_ACTIVE",
          "Your account is not active",
        );
      }

      // 3. Prevent linking a phone already owned by another account.
      const existingPhone = await User.findOne({
        phone,
        _id: { $ne: user._id },
      }).session(mongoSession);

      if (existingPhone) {
        throw new PhoneVerificationError(
          "PHONE_ALREADY_REGISTERED",
          "This phone number is already linked to another account",
        );
      }

      // 4. Find an existing PHONE_OTP identity for this account.
      const existingIdentity = await AuthIdentity.findOne({
        userId: user._id,
        provider: AuthProvider.PHONE_OTP,
      }).session(mongoSession);

      // Check whether this phone belongs to another identity.
      const phoneIdentity = await AuthIdentity.findOne({
        provider: AuthProvider.PHONE_OTP,
        providerSubject: phone,
      }).session(mongoSession);

      if (phoneIdentity && !phoneIdentity.userId.equals(user._id)) {
        throw new PhoneVerificationError(
          "PHONE_IDENTITY_ALREADY_LINKED",
          "This phone number is linked to another FarmLand account",
        );
      }

      // 5. Replace an old PHONE_OTP identity if the user changes numbers.
      if (existingIdentity && existingIdentity.providerSubject !== phone) {
        await AuthIdentity.deleteOne(
          { _id: existingIdentity._id },
          { session: mongoSession },
        );
      }

      // 6. Create the identity if it doesn't already exist.
      if (!phoneIdentity) {
        await AuthIdentity.create(
          [
            {
              userId: user._id,
              provider: AuthProvider.PHONE_OTP,
              providerSubject: phone,
              verifiedAt: new Date(),
            },
          ],
          { session: mongoSession },
        );
      } else if (!phoneIdentity.verifiedAt) {
        phoneIdentity.verifiedAt = new Date();
        await phoneIdentity.save({ session: mongoSession });
      }

      // 7. Update the existing user.
      user.phone = phone;
      user.isPhoneVerified = true;

      await user.save({ session: mongoSession });

      result = {
        phone: user.phone,
        isPhoneVerified: user.isPhoneVerified,
      };
    });

    if (!result) {
      throw new Error("Phone verification could not be completed");
    }
    // Record successful phone verification.
    // Audit failure must not interrupt phone verification.
    try {
      await createAuditLog({
        actor: {
          userId: input.userId,
          role: null,
        },
        action: AuditAction.VERIFICATION_SUBMITTED,
        target: {
          resourceType: "USER_PHONE_VERIFICATION",
          resourceId: input.userId,
        },
        status: AuditStatus.SUCCESS,
        metadata: {
          verificationType: "PHONE",
          provider: "PHONE_OTP",
          reason: "PHONE_VERIFICATION_SUCCESS",
        },
        ipAddress: input.ipAddress ?? null,
        userAgent: input.userAgent ?? null,
      });
    } catch (auditError) {
      console.error("Phone verification audit logging failed:", auditError);
    }
    return {
      verified: true,
      phone: result.phone,
      isPhoneVerified: result.isPhoneVerified,
    };
  } catch (error) {
    if (error instanceof PhoneVerificationError) {
      throw error;
    }

    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === 11000
    ) {
      throw new PhoneVerificationError(
        "PHONE_ALREADY_REGISTERED",
        "This phone number is already linked to another account",
      );
    }

    throw error;
  } finally {
    await mongoSession.endSession();
  }
}
