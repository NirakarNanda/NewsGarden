import mongoose from "mongoose";
import { env } from "./env.js";

export async function connectDatabase(): Promise<void> {
  try {
    await mongoose.connect(env.mongodbUri, {
      // Fail fast with a clear log instead of hanging ~30s when
      // Atlas IP allowlist / network is wrong.
      serverSelectionTimeoutMS: 10000,
    });

    console.log("🟢 MongoDB connected");
    console.log(`📦 Database: ${mongoose.connection.name}`);
  } catch (error) {
    console.error("🔴 MongoDB connection failed");

    console.error(error);

    process.exit(1);
  }
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();

  console.log("MongoDB disconnected");
}