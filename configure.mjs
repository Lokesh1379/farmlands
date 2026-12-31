import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { parseEnv } from "node:util";
const file = "farmlands-api/.env";
if (!existsSync(file)) {
  const template = readFileSync(file + ".example", "utf8").replace(
    /^OTP_HASH_SECRET=.*$/m,
    "OTP_HASH_SECRET=" + randomBytes(32).toString("hex"),
  );
  writeFileSync(file, template, { flag: "wx", mode: 0o600 });
  console.log("Created farmlands-api/.env with a fresh OTP secret.");
} else console.log("Kept the existing farmlands-api/.env unchanged.");
const settings = parseEnv(readFileSync(file, "utf8"));
if (!settings.MONGODB_URI)
  console.log(
    "Set MONGODB_URI in farmlands-api/.env to your Atlas connection string including the database name.",
  );
