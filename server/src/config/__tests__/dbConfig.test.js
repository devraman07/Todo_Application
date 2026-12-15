import { describe, it, expect } from "vitest";
import { parseDbConfig } from "../dbConfig.js";

const base = {
  NODE_ENV: "development",
  DATABASE_URL:
    "postgresql://postgres:todo_password@localhost:5433/todo_dev",
};

describe("parseDbConfig", () => {
  it("applies defaults, derives the neon driver and database name", () => {
    const cfg = parseDbConfig({ ...base });
    expect(cfg).toMatchObject({
      poolMax: 10,
      idleTimeoutMs: 10000,
      driver: "neon",
      databaseName: "todo_dev",
      directUrl:
        "postgresql://postgres:todo_password@localhost:5433/todo_dev",
    });
    expect(Object.isFrozen(cfg)).toBe(true);
  });

  it("uses the pg driver in test mode", () => {
    const cfg = parseDbConfig({
      NODE_ENV: "test",
      DATABASE_URL:
        "postgresql://postgres:todo_password@localhost:5433/todo_test",
    });
    expect(cfg.driver).toBe("pg");
    expect(cfg.databaseName).toBe("todo_test");
  });

  it("hard-fails when the test env points at a non-todo_test database (Review Focus #2)", () => {
    expect(() =>
      parseDbConfig({
        NODE_ENV: "test",
        DATABASE_URL:
          "postgresql://postgres:pw@localhost:5433/todo_production",
      })
    ).toThrow();
  });

  it("requires DATABASE_URL", () => {
    let caught;
    try {
      parseDbConfig({ NODE_ENV: "development" });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeTruthy();
    expect(caught.issues.map((i) => i.path?.[0])).toContain("DATABASE_URL");
  });

  it("honors DATABASE_URL_DIRECT and pool settings", () => {
    const cfg = parseDbConfig({
      ...base,
      DATABASE_URL_DIRECT:
        "postgresql://postgres:pw@localhost:5432/todo_dev_direct",
      DB_POOL_MAX: "20",
      DB_IDLE_TIMEOUT_MS: "5000",
    });
    expect(cfg.directUrl).toBe(
      "postgresql://postgres:pw@localhost:5432/todo_dev_direct"
    );
    expect(cfg.poolMax).toBe(20);
    expect(cfg.idleTimeoutMs).toBe(5000);
  });

  it("rejects an invalid DATABASE_URL", () => {
    expect(() =>
      parseDbConfig({ ...base, DATABASE_URL: "not-a-url" })
    ).toThrow();
  });
});
