import OTPRateLimit from "./otp-rate-limit.model.js";

const HOURLY_LIMIT = 5;
const DAILY_LIMIT = 10;

function getWindowStart(date: Date, window: "HOURLY" | "DAILY") {
  const timestamp = date.getTime();

  const duration = window === "HOURLY" ? 60 * 60 * 1000 : 24 * 60 * 60 * 1000;

  return new Date(Math.floor(timestamp / duration) * duration);
}

async function consumeWindow(
  destination: string,
  window: "HOURLY" | "DAILY",
  limit: number,
  now: Date,
): Promise<boolean> {
  const windowStartedAt = getWindowStart(now, window);

  const duration = window === "HOURLY" ? 60 * 60 * 1000 : 24 * 60 * 60 * 1000;

  const expiresAt = new Date(windowStartedAt.getTime() + duration);

  const filter = {
    destination,
    window,
    windowStartedAt,
  };

  const update = [
    {
      $set: {
        count: {
          $min: [{ $add: [{ $ifNull: ["$count", 0] }, 1] }, limit + 1],
        },
        expiresAt: {
          $ifNull: ["$expiresAt", expiresAt],
        },
      },
    },
  ] as never;

  try {
    const counter = await OTPRateLimit.findOneAndUpdate(filter, update, {
      upsert: true,
      returnDocument: "after",
      setDefaultsOnInsert: false,
      updatePipeline: true,
    });

    return Boolean(counter && counter.count <= limit);
  } catch (error) {
    const isDuplicateKey =
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === 11000;

    if (!isDuplicateKey) {
      throw error;
    }

    // Another request created the counter first.
    // Update that existing counter without attempting another upsert.
    const counter = await OTPRateLimit.findOneAndUpdate(filter, update, {
      returnDocument: "after",
      updatePipeline: true,
    });

    return Boolean(counter && counter.count <= limit);
  }
}

export async function consumeOTPRateLimit(
  destination: string,
): Promise<boolean> {
  const now = new Date();

  // Check daily allowance first.
  const dailyAllowed = await consumeWindow(
    destination,
    "DAILY",
    DAILY_LIMIT,
    now,
  );

  if (!dailyAllowed) {
    return false;
  }

  // Consume hourly allowance only when daily allowance is available.
  return consumeWindow(destination, "HOURLY", HOURLY_LIMIT, now);
}
