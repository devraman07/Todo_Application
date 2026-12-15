import { describe, it, expect } from "vitest";
import { ConfigError } from "../errors.js";
import { loadConfig } from "../index.js";

const validEnv = {
  NODE_ENV: "development",
  JWT_SECRET: "dev-secret",
  DATABASE_URL:
    "postgresql://postgres:todo_password@localhost:5433/todo_dev",
};

describe("loadConfig", () => {
  it("composes app and db config into one frozen object", () => {
    const cfg = loadConfig({ ...validEnv }, { skipLoadEnv: true });
    expect(cfg.nodeEnv).toBe("development");
    expect(cfg.app.port).toBe(3000);
    expect(cfg.db.driver).toBe("neon");
    expect(Object.isFrozen(cfg)).toBe(true);
  });

  it("aggregates every problem into a single ConfigError (Review Focus #4)", () => {
    let caught;
    try {
      // No JWT_SECRET, no DATABASE_URL, no ALLOWED_ORIGINS in production.
      loadConfig({ NODE_ENV: "production" }, { skipLoadEnv: true });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(ConfigError);
    const variables = caught.issues.map((i) => i.variable);
    expect(variables).toContain("JWT_SECRET");
    expect(variables).toContain("DATABASE_URL");
    expect(variables).toContain("ALLOWED_ORIGINS");
    expect(caught.message).toMatch(/Configuration is invalid/);
    expect(caught.message).toMatch(/required|must/i);
  });

  it("reports an unknown NODE_ENV with the allowed values (Review Focus #1)", () => {
    let caught;
    try {
      loadConfig({ ...validEnv, NODE_ENV: "prod" }, { skipLoadEnv: true });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(ConfigError);
    expect(caught.issues.map((i) => i.variable)).toContain("NODE_ENV");
    expect(caught.issues.map((i) => i.message).join(" ")).toMatch(/production/);
  });

  it("loads env files by default (skipLoadEnv=false still parses)", () => {
    // .env.test is loaded via vitest.setup.js, and NODE_ENV=test there.
    const cfg = loadConfig({ ...process.env });
    expect(cfg.nodeEnv).toBe("test");
    expect(cfg.db.databaseName).toBe("todo_test");
  });
});
