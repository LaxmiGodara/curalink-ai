import mongoose from "mongoose";

let hasAttemptedConnection = false;

export const connectToDatabase = async () => {
  if (hasAttemptedConnection || !process.env.MONGODB_URI) {
    if (!process.env.MONGODB_URI) {
      console.warn(
        "MongoDB URI not found. Conversation memory is disabled until MONGODB_URI is configured.",
      );
    }

    hasAttemptedConnection = true;
    return;
  }

  try {
    await mongoose.connect(process.env.MONGODB_URI, {
      serverSelectionTimeoutMS: 5000,
      maxPoolSize: 10,
      minPoolSize: 1,
    });
    console.log("Connected to MongoDB");
  } catch (error) {
    console.warn("MongoDB connection failed:", error.message);
  } finally {
    hasAttemptedConnection = true;
  }
};

export const isDatabaseReady = () => mongoose.connection.readyState === 1;

export const closeDatabase = async () => {
  if (mongoose.connection.readyState === 0) {
    return;
  }

  await mongoose.connection.close();
};
