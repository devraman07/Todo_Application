import { describe, it, expect } from "vitest";
import path from "node:path";
import { loadEnv } from "../loadEnv.js";

// Fake dotenv.config matching the dotenv v18 API:
// config({ path, override, processEnv }) fills only keys not already
// present in processEnv when override is false.
function fakeDotenv(applied) {
  return ({ path, override, processEnv }) => {
    applied.push({ path, override });
    processEnv.FROM_FILE ??= "loaded";
    return { parsed: {} };
  };
}

describe("loadEnv", () => {
  it("loads .env.<NODE_ENV> and never overrides real env (Review Focus #5)", () => {
    const applied = [];
    const env = { NODE_ENV: "production", JWT_SECRET: "injected" };
    const result = loadEnv({
      env,
      baseDir: "/app/server",
      fileExists: (p) => p.endsWith(".env.production"),
      dotenvConfig: fakeDotenv(applied),
    });
    expect(result).toEqual({
      nodeEnv: "production",
      envFileLoaded: path.join("/app/server", ".env.production"),
    });
    expect(applied[0].override).toBe(false);
    expect(env.JWT_SECRET).toBe("injected"); // real env wins
    expect(env.FROM_FILE).toBe("loaded");
  });

  it("falls back to .env when .env.<NODE_ENV> does not exist", () => {
    const applied = [];
    const env = { NODE_ENV: "development" };
    const result = loadEnv({
      env,
      baseDir: "/app/server",
      fileExists: (p) => p.replace(/\\/g, "/").endsWith("/.env"),
      dotenvConfig: fakeDotenv(applied),
    });
    expect(result.envFileLoaded).toBe(path.join("/app/server", ".env"));
  });

  it("defaults NODE_ENV to development", () => {
    const env = {};
    const result = loadEnv({
      env,
      baseDir: "/app/server",
      fileExists: () => false,
      dotenvConfig: fakeDotenv([]),
    });
    expect(result.nodeEnv).toBe("development");
    expect(result.envFileLoaded).toBeNull();
  });
});
