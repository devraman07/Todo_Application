import dotenv from "dotenv";

dotenv.config();

const WITH_TIMEZONE = true;

const requiredEnvVariables = ["JWT_SECRET", "DATABASE_URL"];

/**
 * Validate required environment variables.
 * Throws an error if any are missing.
 */
export function validateEnv() {
  const missing = requiredEnvVariables.filter(
    (key) => !process.env[key]
  );

  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missing.join(", ")}`
    );
  }
}

// Validate environment variables during application startup.
if (process.env.NODE_ENV !== "test") {
  validateEnv();
}

const config = {
  JWT_SECRET: process.env.JWT_SECRET,
  DATABASE_URL: process.env.DATABASE_URL,
  NODE_ENV: process.env.NODE_ENV || "development",
  WITH_TIMEZONE,
  ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS || "http://localhost:5173",
};

export default config;