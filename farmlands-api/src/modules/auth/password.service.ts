import argon2 from "argon2";

const ARGON2_OPTIONS = {
  type: argon2.argon2id as 2,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
};

// Hash a password before storing it.
export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, ARGON2_OPTIONS);
}

// Verify a password during login.
export async function verifyPassword(
  password: string,
  passwordHash: string,
): Promise<boolean> {
  try {
    return await argon2.verify(passwordHash, password);
  } catch {
    return false;
  }
}
let dummyPasswordHash: string;

export async function initializePasswordService(): Promise<void> {
  dummyPasswordHash = await hashPassword("FarmLand-Dummy-Password-Do-Not-Use");
}

export async function performDummyPasswordVerification(
  password: string,
): Promise<void> {
  if (!dummyPasswordHash) {
    throw new Error("Password service has not been initialized");
  }

  await verifyPassword(password, dummyPasswordHash);
}
