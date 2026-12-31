import { createHash, randomBytes } from "node:crypto";
import { Types, type ClientSession } from "mongoose";
import RegistrationToken from "./registration-token.model.js";

const REGISTRATION_TOKEN_EXPIRY_MINUTES = 10;

const REGISTRATION_TOKEN_EXPIRY_MS =
  REGISTRATION_TOKEN_EXPIRY_MINUTES * 60 * 1000;

export class RegistrationTokenError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "RegistrationTokenError";
  }
}

interface CreateRegistrationTokenResult {
  token: string;
  expiresAt: Date;
}

function hashRegistrationToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/**
 * Create a registration token for a verified phone number.
 */
export async function createRegistrationToken(
  phone: string,
): Promise<CreateRegistrationTokenResult> {
  const now = new Date();

  const token = randomBytes(32).toString("base64url");

  const expiresAt = new Date(now.getTime() + REGISTRATION_TOKEN_EXPIRY_MS);

  const tokenHash = hashRegistrationToken(token);

  await RegistrationToken.updateMany(
    {
      phone,
      consumedAt: null,
    },
    {
      $set: {
        consumedAt: now,
      },
    },
  );

  await RegistrationToken.create({
    phone,
    tokenHash,
    expiresAt,
    consumedAt: null,
  });

  return {
    token,
    expiresAt,
  };
}

/**
 * Validate a registration token without consuming it.
 */
export async function validateRegistrationToken(
  token: string,
): Promise<{ phone: string; tokenId: Types.ObjectId }> {
  if (!token) {
    throw new RegistrationTokenError(
      "REGISTRATION_TOKEN_INVALID",
      "Invalid registration token",
    );
  }

  const tokenHash = hashRegistrationToken(token);

  const registrationToken = await RegistrationToken.findOne({
    tokenHash,
    consumedAt: null,
    expiresAt: { $gt: new Date() },
  });

  if (!registrationToken) {
    throw new RegistrationTokenError(
      "REGISTRATION_TOKEN_INVALID",
      "Registration token is invalid, expired or already used",
    );
  }

  return {
    phone: registrationToken.phone,
    tokenId: registrationToken._id,
  };
}

/**
 * Consume a registration token atomically.
 */
export async function consumeRegistrationToken(
  tokenId: Types.ObjectId,
  mongoSession?: ClientSession,
): Promise<string> {
  const registrationToken = await RegistrationToken.findOneAndUpdate(
    {
      _id: tokenId,
      consumedAt: null,
      expiresAt: { $gt: new Date() },
    },
    {
      $set: {
        consumedAt: new Date(),
      },
    },
    {
      returnDocument: "before",
      ...(mongoSession ? { session: mongoSession } : {}),
    },
  );

  if (!registrationToken) {
    throw new RegistrationTokenError(
      "REGISTRATION_TOKEN_INVALID",
      "Registration token is invalid, expired or already used",
    );
  }

  return registrationToken.phone;
}
