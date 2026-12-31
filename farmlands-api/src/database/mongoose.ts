import mongoose from "mongoose";

import { env } from "../config/env.js";

export async function connectDatabase(): Promise<void> {
  try {
    mongoose.connection.on("connected", () => {
      console.log("MongoDB connected successfully");
    });

    mongoose.connection.on("error", (error) => {
      console.error("MongoDB connection error", error.name);
    });

    mongoose.connection.on("disconnected", () => {
      console.warn("MongoDB disconnected");
    });

    await mongoose.connect(env.MONGODB_URI, {
      serverSelectionTimeoutMS: 10000,
      maxPoolSize: 10,
      minPoolSize: 2,
      autoIndex:
        env.NODE_ENV !== "production" && process.env.FARMLAND_LOCAL !== "1",
      autoCreate: process.env.FARMLAND_LOCAL !== "1",
    });

    console.log(`MongoDB database connected: ${mongoose.connection.name}`);
  } catch (error) {
    throw new Error(
      "MongoDB connection failed. Check MONGODB_URI, Atlas network access and database user permissions.",
    );
  }
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    console.log("MongoDB disconnected successfully");
  }
}

export function isDatabaseConnected(): boolean {
  return mongoose.connection.readyState === 1;
}
