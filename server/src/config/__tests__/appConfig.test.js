import { describe, it, expect } from "vitest";
import { parseAppConfig } from "../appConfig.js";

const base = { JWT_SECRET: "dev-secret", NODE_ENV: "development" };

describe("parseAppConfig", () => {
  it("applies development defaults", () => {
    const cfg = parseAppConfig({ ...base });
    expect(cfg).toMatchObject({
      nodeEnv: "development",
      port: 3000,
      allowedOrigins: ["http://localhost:5173"],
      withTimezone: true,
      isTest: false,
      isProduction: false,
      isDevelopment: true,
      enableRateLimit: true,
      startServer: true,
    });
    expect(Object.isFrozen(cfg)).toBe(true);
  });

  it("parses test mode derived flags", () => {
    const cfg = parseAppConfig({ ...base, NODE_ENV: "test" });
    expect(cfg.isTest).toBe(true);
    expect(cfg.enableRateLimit).toBe(false);
    expect(cfg.startServer).toBe(false);
  });

  it("rejects an unknown NODE_ENV naming the allowed values (Review Focus #1)", () => {
    let caught;
    try {
      parseAppConfig({ ...base, NODE_ENV: "prod" });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeTruthy();
    const messages = caught.issues.map((i) => i.message).join(" ");
    const paths = caught.issues.map((i) => i.path?.[0]).join(" ");
    expect(messages).toMatch(/development/);
    expect(messages).toMatch(/production/);
    expect(paths).toContain("NODE_ENV");
  });

  it("requires JWT_SECRET", () => {
    let caught;
    try {
      parseAppConfig({ NODE_ENV: "development" });
    } catch (err) {
      caught = err;
    }
    expect(caught.issues.map((i) => i.path?.[0])).toContain("JWT_SECRET");
  });

  it("rejects weak/short JWT_SECRET in production (Review Focus #3)", () => {
    for (const weak of [
      "secret",
      "test-secret-key-for-testing-only",
      "short",
      // The exact placeholder shipped in server/.env.example — copying it
      // verbatim into production must fail validation.
      "replace-with-a-32-plus-character-secret-for-production-min-32-chars",
    ]) {
      let caught;
      try {
        parseAppConfig({
          NODE_ENV: "production",
          JWT_SECRET: weak,
          ALLOWED_ORIGINS: "https://app.example.com",
        });
      } catch (err) {
        caught = err;
      }
      expect(caught, `expected production to reject weak secret "${weak}"`).toBeTruthy();
      expect(caught.issues.map((i) => i.path?.[0])).toContain("JWT_SECRET");
    }
    const ok = parseAppConfig({
      NODE_ENV: "production",
      JWT_SECRET: "x".repeat(32),
      ALLOWED_ORIGINS: "https://app.example.com",
    });
    expect(ok.isProduction).toBe(true);
  });

  it("validates PORT range", () => {
    expect(() => parseAppConfig({ ...base, PORT: "abc" })).toThrow();
    expect(() => parseAppConfig({ ...base, PORT: "70000" })).toThrow();
    expect(parseAppConfig({ ...base, PORT: "4000" }).port).toBe(4000);
  });

  it("normalizes ALLOWED_ORIGINS to a trimmed array and requires it in production", () => {
    expect(
      parseAppConfig({ ...base, ALLOWED_ORIGINS: " https://a.com , https://b.com " })
        .allowedOrigins
    ).toEqual(["https://a.com", "https://b.com"]);

    let caught;
    try {
      parseAppConfig({ NODE_ENV: "production", JWT_SECRET: "x".repeat(32) });
    } catch (err) {
      caught = err;
    }
    expect(caught.issues.map((i) => i.path?.[0])).toContain("ALLOWED_ORIGINS");
  });

  it("parses WITH_TIMEZONE=false", () => {
    expect(parseAppConfig({ ...base, WITH_TIMEZONE: "false" }).withTimezone).toBe(false);
  });
});
