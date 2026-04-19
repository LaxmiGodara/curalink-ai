import dotenv from "dotenv";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import express from "express";
import cors from "cors";
import searchRouter from "./routes/search.routes.js";
import {
  closeDatabase,
  connectToDatabase,
  isDatabaseReady,
} from "./services/database.service.js";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const app = express();
const host = process.env.HOST || "0.0.0.0";
const port = process.env.PORT || 5000;
const deploymentStartedAt = Date.now();
const allowedOrigins = (process.env.CORS_ORIGIN || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
const clientBuildDir = path.resolve(
  __dirname,
  process.env.CLIENT_BUILD_DIR || "../client/build",
);
const shouldServeClientBuild =
  process.env.SERVE_CLIENT_BUILD !== "false" && fs.existsSync(clientBuildDir);

const corsOptions = {
  origin(origin, callback) {
    if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
      callback(null, true);
      return;
    }

    const error = new Error("Request origin is not allowed by CORS.");
    error.statusCode = 403;
    callback(error);
  },
};

let server = null;
let isShuttingDown = false;

app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(cors(corsOptions));
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: false, limit: "1mb" }));

app.get("/health", (_req, res) => {
  res.json({
    status: "ok",
    uptimeSeconds: Math.round(process.uptime()),
    databaseReady: isDatabaseReady(),
    timestamp: new Date().toISOString(),
  });
});

app.get("/ready", (_req, res) => {
  res.status(200).json({
    ready: true,
    databaseReady: isDatabaseReady(),
    servingClientBuild: shouldServeClientBuild,
    uptimeSeconds: Math.round(process.uptime()),
  });
});

app.use("/api/search", searchRouter);

if (shouldServeClientBuild) {
  app.use(
    express.static(clientBuildDir, {
      index: false,
      maxAge: process.env.NODE_ENV === "production" ? "1d" : 0,
    }),
  );

  app.get(/^(?!\/api|\/health|\/ready).*/, (_req, res) => {
    res.sendFile(path.join(clientBuildDir, "index.html"));
  });
}

app.use((error, _req, res, _next) => {
  console.error("UNHANDLED ERROR:", error);
  const statusCode =
    Number.isInteger(error?.statusCode) && error.statusCode >= 400
      ? error.statusCode
      : 500;

  res.status(statusCode).json({
    error:
      error?.message || "Something went wrong while processing the request.",
    sourceStatus: error?.sourceStatus || undefined,
  });
});

const startServer = async () => {
  try {
    await connectToDatabase();

    server = app.listen(port, host, () => {
      console.log(`Server running on http://${host}:${port}`);
      console.log(`Database ready: ${isDatabaseReady() ? "yes" : "no"}`);

      if (shouldServeClientBuild) {
        console.log(`Serving client build from ${clientBuildDir}`);
      } else {
        console.log("Client build serving is disabled or build output is missing.");
      }
    });
  } catch (error) {
    console.error("Failed to start server:", error);
    process.exit(1);
  }
};

const shutdown = async (signal) => {
  if (isShuttingDown) {
    return;
  }

  isShuttingDown = true;
  console.log(
    `Received ${signal}. Shutting down after ${Math.round((Date.now() - deploymentStartedAt) / 1000)}s uptime...`,
  );

  try {
    await new Promise((resolve) => {
      if (!server) {
        resolve();
        return;
      }

      server.close(() => resolve());
    });
    await closeDatabase();
  } catch (error) {
    console.error("Graceful shutdown failed:", error);
  } finally {
    process.exit(0);
  }
};

process.on("SIGINT", () => {
  void shutdown("SIGINT");
});

process.on("SIGTERM", () => {
  void shutdown("SIGTERM");
});

process.on("unhandledRejection", (error) => {
  console.error("UNHANDLED REJECTION:", error);
});

process.on("uncaughtException", (error) => {
  console.error("UNCAUGHT EXCEPTION:", error);
});

void startServer();
