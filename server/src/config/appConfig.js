import { z } from "zod";

// Secrets that must never be used in production, however long they are.
// Keep in sync with the placeholder values documented in server/.env.example.
const WEAK_PRODUCTION_SECRETS = new Set([
  "secret",
  "test-secret-key-for-testing-only",
  "your-secret-key",
  "change-me",
  "replace-with-a-32-plus-character-secret",
  "replace-with-a-32-plus-character-secret-for-production-min-32-chars",
]);

const trimToUndefined = (value) =>
  typeof value === "string" ? (value.trim() === "" ? undefined : value.trim()) : value;

/**
 * App-scoped configuration schema.
 *
 * Every Zod message is self-contained (it includes the variable name) so the
 * aggregated ConfigError block reads: `- JWT_SECRET: JWT_SECRET is required …`.
 * Production-only rules live in the object-level superRefine so they can see
 * NODE_ENV alongside the value being checked.
 */
const appEnvSchema = z
  .object({
    NODE_ENV: z.preprocess(
      trimToUndefined,
      z
        .enum(["development", "test", "production"], {
          error:
            "NODE_ENV must be one of development, test, production (check for typos like \"prod\")",
        })
        .default("development")
    ),
    PORT: z.preprocess(
      trimToUndefined,
      z.coerce
        .number({
          error:
            'PORT is not a number — use an integer between 1 and 65535, e.g. PORT=3000',
        })
        .int({
          error:
            'PORT is not a number — use an integer between 1 and 65535, e.g. PORT=3000',
        })
        .min(1, { error: "PORT must be between 1 and 65535" })
        .max(65535, { error: "PORT must be between 1 and 65535" })
        .default(3000)
    ),
    // Optional at the field level on purpose: the "required" rule lives in
    // superRefine below so that a production deploy missing JWT_SECRET still
    // gets its ALLOWED_ORIGINS issue reported in the same pass (Zod skips
    // superRefine when any field-level parse has already failed).
    JWT_SECRET: z.preprocess(trimToUndefined, z.string().optional()),
    ALLOWED_ORIGINS: z.preprocess(
      (value) =>
        typeof value === "string"
          ? value
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean)
          : value,
      z
        .array(
          z.url({ error: "ALLOWED_ORIGINS entries must be valid URLs, e.g. https://app.example.com" })
        )
        .optional()
    ),
    WITH_TIMEZONE: z.preprocess(
      (value) => {
        if (value === undefined) return true;
        if (typeof value === "boolean") return value;
        if (typeof value === "string") {
          const v = value.trim().toLowerCase();
          if (v === "false" || v === "0" || v === "no" || v === "off") return false;
          if (v === "true" || v === "1" || v === "yes" || v === "on") return true;
        }
        return value; // let zod reject it with a type error
      },
      z.boolean({ error: "WITH_TIMEZONE must be true or false" }).default(true)
    ),
  })
  .superRefine((values, ctx) => {
    if (!values.JWT_SECRET) {
      ctx.addIssue({
        code: "custom",
        path: ["JWT_SECRET"],
        message:
          "JWT_SECRET is required — set JWT_SECRET in the env file for this environment (see .env.example)",
      });
    }
    if (values.NODE_ENV === "production") {
      const secret = values.JWT_SECRET ?? "";
      if (secret && (secret.length < 32 || WEAK_PRODUCTION_SECRETS.has(secret))) {
        ctx.addIssue({
          code: "custom",
          path: ["JWT_SECRET"],
          message:
            "JWT_SECRET is too weak for production — use a random secret of at least 32 characters (never reuse the test secret)",
        });
      }
      if (!values.ALLOWED_ORIGINS || values.ALLOWED_ORIGINS.length === 0) {
        ctx.addIssue({
          code: "custom",
          path: ["ALLOWED_ORIGINS"],
          message:
            "ALLOWED_ORIGINS is required in production — set ALLOWED_ORIGINS to your public origin(s), e.g. https://app.example.com (see .env.example)",
        });
      }
    }
  });

/**
 * Parse and validate application configuration from a raw env object.
 *
 * @param {Record<string, string | undefined>} env
 * @returns {Readonly<{
 *   nodeEnv: string, port: number, jwtSecret: string,
 *   allowedOrigins: string[], withTimezone: boolean,
 *   isDevelopment: boolean, isTest: boolean, isProduction: boolean,
 *   enableRateLimit: boolean, startServer: boolean,
 * }>} frozen app config with derived flags
 * @throws {z.ZodError} with one issue per invalid variable (path[0] = var name)
 */
export function parseAppConfig(env) {
  const parsed = appEnvSchema.parse(env ?? {});

  const nodeEnv = parsed.NODE_ENV;
  const isTest = nodeEnv === "test";
  const isProduction = nodeEnv === "production";

  return Object.freeze({
    nodeEnv,
    port: parsed.PORT,
    jwtSecret: parsed.JWT_SECRET,
    allowedOrigins: Object.freeze(
      parsed.ALLOWED_ORIGINS && parsed.ALLOWED_ORIGINS.length > 0
        ? [...parsed.ALLOWED_ORIGINS]
        : ["http://localhost:5173"]
    ),
    withTimezone: parsed.WITH_TIMEZONE,
    isDevelopment: nodeEnv === "development",
    isTest,
    isProduction,
    // Derived behavioural flags so consumers never read NODE_ENV directly.
    enableRateLimit: !isTest,
    startServer: !isTest,
  });
}
