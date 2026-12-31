const SENSITIVE_FIELD_NAMES = new Set([
  "password",
  "passwordhash",
  "currentpassword",
  "newpassword",
  "confirmpassword",
  "otp",
  "otpcode",
  "otphash",
  "codehash",
  "token",
  "accesstoken",
  "refreshtoken",
  "idtoken",
  "sessiontoken",
  "registrationtoken",
  "passwordresettoken",
  "verificationtoken",
  "authorization",
  "cookie",
  "setcookie",
  "apikey",
  "secret",
  "clientsecret",
  "privatekey",
]);

const REDACTED_VALUE = "[REDACTED]";

const UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function normalizeFieldName(fieldName: string): string {
  return fieldName.replace(/[-_\s]/g, "").toLowerCase();
}

function isSensitiveField(fieldName: string): boolean {
  return SENSITIVE_FIELD_NAMES.has(normalizeFieldName(fieldName));
}

function isPlainObject(value: object): boolean {
  const prototype = Object.getPrototypeOf(value);

  return prototype === Object.prototype || prototype === null;
}

function redactValue<T>(value: T, seen: WeakMap<object, unknown>): T {
  if (value === null || value === undefined) {
    return value;
  }

  if (typeof value !== "object") {
    return value;
  }

  // Preserve special objects such as Date, RegExp, ObjectId,
  // Buffer, Map, Set and other BSON/class instances.
  if (!Array.isArray(value) && !isPlainObject(value)) {
    return value;
  }

  const existing = seen.get(value);

  if (existing !== undefined) {
    return existing as T;
  }

  if (Array.isArray(value)) {
    const sanitized: unknown[] = [];

    seen.set(value, sanitized);

    for (const item of value) {
      sanitized.push(redactValue(item, seen));
    }

    return sanitized as T;
  }

  const prototype = Object.getPrototypeOf(value);
  const sanitized = Object.create(prototype) as Record<string, unknown>;

  seen.set(value, sanitized);

  for (const [key, nestedValue] of Object.entries(value)) {
    // Never copy prototype-related keys.
    if (UNSAFE_KEYS.has(key)) {
      continue;
    }

    const safeValue = isSensitiveField(key)
      ? REDACTED_VALUE
      : redactValue(nestedValue, seen);

    Object.defineProperty(sanitized, key, {
      value: safeValue,
      enumerable: true,
      configurable: true,
      writable: true,
    });
  }

  return sanitized as T;
}

export function redactSensitiveData<T>(value: T): T {
  return redactValue(value, new WeakMap<object, unknown>());
}
