import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

// server/ directory (two levels up from src/config/), so env files are
// resolved relative to the project regardless of the process cwd.
const SERVER_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  ".."
);

/**
 * Resolve NODE_ENV and load the matching env file into `env`.
 *
 * Resolution order:
 *   1. NODE_ENV from the real environment (default "development")
 *   2. `<baseDir>/.env.<NODE_ENV>` if it exists
 *   3. `<baseDir>/.env` as fallback
 *
 * Loading uses dotenv with `override: false`, so values already present in
 * the real environment (Docker/CI/production injection, test setup) always
 * win over file contents. Only one file is loaded per call.
 *
 * This is the single dotenv entry point for the application; nothing else
 * should call dotenv.config().
 *
 * @param {object} [options]
 * @param {object} [options.env=process.env] - target env object to populate
 * @param {string} [options.baseDir=SERVER_DIR] - directory containing env files
 * @param {(p: string) => boolean} [options.fileExists] - injectable for tests
 * @param {(opts: object) => object} [options.dotenvConfig] - injectable for tests
 * @returns {{ nodeEnv: string, envFileLoaded: string | null }}
 */
export function loadEnv({
  env = process.env,
  baseDir = SERVER_DIR,
  fileExists = (p) => fs.existsSync(p),
  dotenvConfig = dotenv.config,
} = {}) {
  const nodeEnv = env.NODE_ENV?.trim() || "development";

  const candidates = [
    path.join(baseDir, `.env.${nodeEnv}`),
    path.join(baseDir, ".env"),
  ];

  let envFileLoaded = null;
  for (const candidate of candidates) {
    if (fileExists(candidate)) {
      // dotenv v18 target option is `processEnv` (defaults to process.env).
      dotenvConfig({ path: candidate, override: false, processEnv: env });
      envFileLoaded = candidate;
      break;
    }
  }

  return { nodeEnv, envFileLoaded };
}
