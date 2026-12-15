import { z } from "zod";
import { ConfigError } from "./errors.js";
import { loadEnv } from "./loadEnv.js";
import { parseAppConfig } from "./appConfig.js";
import { parseDbConfig } from "./dbConfig.js";

export { ConfigError };
export { loadEnv };
export { parseAppConfig };
export { parseDbConfig };

/**
 * Run both independent parsers and collect every issue instead of stopping
 * at the first failure, so `loadConfig` can throw ONE ConfigError listing
 * all problems at once.
 *
 * @param {Record<string, string | undefined>} env
 * @returns {{ app: object, db: object }}
 */
function collectConfigs(env) {
  const issues = [];
  let app = null;
  let db = null;

  try {
    app = parseAppConfig(env);
  } catch (err) {
    if (err instanceof z.ZodError) {
      for (const issue of err.issues) {
        const variable = issue.path?.[0] ?? "UNKNOWN";
        issues.push({ variable, message: issue.message, code: issue.code });
      }
    } else {
      throw err;
    }
  }

  try {
    db = parseDbConfig(env);
  } catch (err) {
    if (err instanceof z.ZodError) {
      for (const issue of err.issues) {
        const variable = issue.path?.[0] ?? "UNKNOWN";
        issues.push({ variable, message: issue.message, code: issue.code });
      }
    } else {
      throw err;
    }
  }

  return { app, db, issues };
}

/**
 * Load + validate the complete configuration.
 *
 * App config and DB config are parsed and validated completely separately,
 * then combined into one frozen `{ app, db, nodeEnv }` object. If anything
 * is missing or invalid, a single ConfigError aggregates ALL problems.
 *
 * @param {Record<string, string | undefined>} [env] raw env object (defaults to process.env)
 * @param {{ skipLoadEnv?: boolean }} [options] skipLoadEnv=true when the caller
 *   injected a fully-formed env object (unit tests, tooling)
 * @returns {Readonly<{ app: object, db: object, nodeEnv: string }>}
 * @throws {ConfigError} listing every missing/invalid variable
 */
export function loadConfig(env = process.env, { skipLoadEnv = false } = {}) {
  if (!skipLoadEnv) {
    loadEnv({ env });
  }

  const { app, db, issues } = collectConfigs(env);
  if (issues.length > 0) {
    throw new ConfigError(issues);
  }

  return Object.freeze({
    app,
    db,
    nodeEnv: app.nodeEnv,
  });
}

/**
 * Eagerly loaded configuration for the running application.
 *
 * Validation happens here — at import time, before the Express app, the DB
 * pool, or the HTTP listener exist — so a misconfigured deploy fails fast
 * with a readable block instead of a stack trace. In tests we rethrow so
 * Vitest can report the failure normally.
 */
let config;
try {
  config = loadConfig();
} catch (err) {
  if (err instanceof ConfigError) {
    console.error(err.message);
    if (process.env.NODE_ENV !== "test") {
      process.exit(1);
    }
  }
  throw err;
}

export default config;
