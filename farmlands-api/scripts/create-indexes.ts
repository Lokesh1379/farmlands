import mongoose from "mongoose";
import { buildApp } from "../src/app.js";
import { connectDatabase, disconnectDatabase } from "../src/database/mongoose.js";

// Load the same models as the API. Never drop existing indexes automatically.
const app = await buildApp();
try {
  await app.ready();
  await connectDatabase();
  for (const model of Object.values(mongoose.models)) {
    await model.createIndexes();
    console.log("Indexes ready for", model.modelName);
  }
} finally {
  await app.close();
  await disconnectDatabase();
}
