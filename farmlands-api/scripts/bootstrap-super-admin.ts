import { read } from "read";
import mongoose, { Types } from "mongoose";

import {
  connectDatabase,
  disconnectDatabase,
} from "../src/database/mongoose.js";

import User from "../src/modules/users/user.model.js";
import { UserRole, UserStatus } from "../src/modules/users/user.types.js";

import AuthIdentity from "../src/modules/auth/auth-identity.model.js";
import { AuthProvider } from "../src/modules/auth/auth.types.js";
import { AdminRole } from "../src/modules/auth/permissions/permission.types.js";
import { hashPassword } from "../src/modules/auth/password.service.js";

const BOOTSTRAP_LOCK_ID = "farmland-initial-super-admin";

async function prompt(message: string, silent = false): Promise<string> {
  const value = await read({
    prompt: message,
    silent,
    replace: silent ? "*" : undefined,
  });

  return value.trim();
}

async function bootstrapSuperAdmin(): Promise<void> {
  try {
    await connectDatabase();

    const lockCollection = mongoose.connection.collection(
      "farmland_bootstrap_locks",
    );

    // Ensure lockId uniqueness before starting the transaction.
    await lockCollection.createIndex({ lockId: 1 }, { unique: true });

    // Check whether bootstrap has already completed.
    const existingLock = await lockCollection.findOne({
      lockId: BOOTSTRAP_LOCK_ID,
    });

    if (existingLock) {
      throw new Error("SUPER_ADMIN bootstrap has already been completed");
    }

    // Additional protection against an existing SUPER_ADMIN.
    const existingSuperAdmin = await User.exists({
      role: UserRole.ADMIN,
      adminRole: AdminRole.SUPER_ADMIN,
    });

    if (existingSuperAdmin) {
      throw new Error("A SUPER_ADMIN account already exists");
    }

    console.log("\n=== FarmLand SUPER_ADMIN Bootstrap ===\n");

    const firstName = await prompt("First name: ");
    const lastName = await prompt("Last name: ");

    const email = (await prompt("Email address: ")).trim().toLowerCase();

    const password = await prompt("Password: ", true);
    const confirmPassword = await prompt("Confirm password: ", true);

    if (!firstName || !lastName || !email) {
      throw new Error("All profile fields are required");
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error("Please enter a valid email address");
    }

    if (email.length > 254) {
      throw new Error("Email address cannot exceed 254 characters");
    }

    if (
      password.length < 8 ||
      password.length > 128 ||
      !/[A-Z]/.test(password) ||
      !/[a-z]/.test(password) ||
      !/[0-9]/.test(password)
    ) {
      throw new Error(
        "Password must contain uppercase, lowercase and numeric characters, and be 8-128 characters long",
      );
    }

    if (password !== confirmPassword) {
      throw new Error("Passwords do not match");
    }

    const existingUser = await User.exists({ email });

    if (existingUser) {
      throw new Error("An account with this email already exists");
    }

    const passwordHash = await hashPassword(password);

    const mongoSession = await mongoose.startSession();

    try {
      await mongoSession.withTransaction(async () => {
        // Acquire the one-time lock atomically.
        await lockCollection.insertOne(
          {
            _id: new Types.ObjectId(),
            lockId: BOOTSTRAP_LOCK_ID,
            purpose: "INITIAL_SUPER_ADMIN",
            createdAt: new Date(),
          },
          { session: mongoSession },
        );

        // Create the first administrator.
        const [user] = await User.create(
          [
            {
              firstName,
              lastName,
              email,
              role: UserRole.ADMIN,
              adminRole: AdminRole.SUPER_ADMIN,
              status: UserStatus.ACTIVE,
              isEmailVerified: true,
              isPhoneVerified: false,
            },
          ],
          { session: mongoSession },
        );

        // Create the administrator's password identity.
        await AuthIdentity.create(
          [
            {
              userId: user._id,
              provider: AuthProvider.EMAIL_PASSWORD,
              providerSubject: email,
              passwordHash,
              verifiedAt: new Date(),
            },
          ],
          { session: mongoSession },
        );
      });
    } finally {
      await mongoSession.endSession();
    }

    console.log("\nSUPER_ADMIN account created successfully.");
    console.log(`Email: ${email}`);
    console.log("Role: ADMIN");
    console.log("Admin role: SUPER_ADMIN");
  } finally {
    await disconnectDatabase();
  }
}

bootstrapSuperAdmin().catch((error: unknown) => {
  console.error(
    "\nSUPER_ADMIN bootstrap failed:",
    error instanceof Error ? error.message : "Unknown error",
  );

  process.exitCode = 1;
});
