import { z } from "zod";

// Guard against accidentally running tests against a real database:
// in test mode the DATABASE_URL must name the local Docker test database.
export const TEST_DATABASE_NAME = "todo_test";

const trimToUndefined = (value) =>
  typeof value === "string" ? (value.trim() === "" ? undefined : value.trim()) : value;

const postgresUrl = (variable) =>
  z
    .string({
      error: `${variable} is required — set ${variable} in the env file for this environment (see .env.example)`,
    })
    .url({ error: `${variable} must be a valid PostgreSQL URL, e.g. postgresql://user:password@host:5432/dbname` })
    .refine(
      (value) => value.startsWith("postgresql://") || value.startsWith("postgres://"),
      {
        message: `${variable} must be a PostgreSQL URL (postgresql:// or postgres://)`,
      }
    );

function databaseNameOf(url) {
  try {
    return new URL(url).pathname.replace(/^\//, "");
  } catch {
    return "";
  }
}

/**
 * Database-scoped configuration schema, kept entirely separate from the app
 * schema so DB settings can evolve (pool sizes, drivers, direct connections)
 * without touching app config.
 */
const dbEnvSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "production"], { error: "NODE_ENV must be one of development, test, production" })
      .default("development"),
    DATABASE_URL: postgresUrl("DATABASE_URL"),
    DATABASE_URL_DIRECT: z.preprocess(
      trimToUndefined,
      z
        .string()
        .url({ error: "DATABASE_URL_DIRECT must be a valid PostgreSQL URL" })
        .refine(
          (value) => value.startsWith("postgresql://") || value.startsWith("postgres://"),
          { message: "DATABASE_URL_DIRECT must be a PostgreSQL URL (postgresql:// or postgres://)" }
        )
        .optional()
    ),
    DB_POOL_MAX: z.preprocess(
      trimToUndefined,
      z.coerce
        .number({ error: "DB_POOL_MAX must be a number (e.g. 10)" })
        .int({ error: "DB_POOL_MAX must be an integer (e.g. 10)" })
        .min(1, { error: "DB_POOL_MAX must be at least 1" })
        .default(10)
    ),
    DB_IDLE_TIMEOUT_MS: z.preprocess(
      trimToUndefined,
      z.coerce
        .number({ error: "DB_IDLE_TIMEOUT_MS must be a number in milliseconds (e.g. 10000)" })
        .int({ error: "DB_IDLE_TIMEOUT_MS must be an integer number of milliseconds (e.g. 10000)" })
        .min(0, { error: "DB_IDLE_TIMEOUT_MS must be 0 or greater" })
        .default(10000)
    ),
  })
  .superRefine((values, ctx) => {
    if (values.NODE_ENV === "test" && values.DATABASE_URL) {
      const name = databaseNameOf(values.DATABASE_URL);
      if (name !== TEST_DATABASE_NAME) {
        ctx.addIssue({
          code: "custom",
          path: ["DATABASE_URL"],
          message:
            `DATABASE_URL points at database "${name}" but NODE_ENV=test requires the "${TEST_DATABASE_NAME}" database — tests must never run against a dev/production database (see .env.test)`,
        });
      }
    }
  });

/**
 * Parse and validate database configuration from a raw env object.
 *
 * @param {Record<string, string | undefined>} env
 * @returns {Readonly<{
 *   url: string, directUrl: string, poolMax: number, idleTimeoutMs: number,
 *   driver: "pg" | "neon", databaseName: string,
 * }>} frozen db config with derived driver and database name
 * @throws {z.ZodError} with one issue per invalid variable (path[0] = var name)
 */
export function parseDbConfig(env) {
  const parsed = dbEnvSchema.parse(env ?? {});

  const nodeEnv = parsed.NODE_ENV;
  const url = parsed.DATABASE_URL;

  return Object.freeze({
    url,
    directUrl: parsed.DATABASE_URL_DIRECT ?? url,
    poolMax: parsed.DB_POOL_MAX,
    idleTimeoutMs: parsed.DB_IDLE_TIMEOUT_MS,
    // "pg" (TCP) for local Docker Postgres in test; Neon serverless otherwise.
    driver: nodeEnv === "test" ? "pg" : "neon",
    databaseName: databaseNameOf(url),
  });
}
