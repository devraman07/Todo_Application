import { describe, it, expect } from "vitest";
import { ConfigError } from "../errors.js";

describe("ConfigError", () => {
  it("renders every issue with variable, problem and hint", () => {
    const err = new ConfigError([
      {
        variable: "JWT_SECRET",
        message:
          "JWT_SECRET: is required — set JWT_SECRET in server/.env.production (see .env.example)",
        code: "required",
      },
      {
        variable: "PORT",
        message: 'PORT: "abc" is not a number — use an integer between 1 and 65535',
        code: "invalid_type",
      },
    ]);
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe("ConfigError");
    expect(err.issues).toHaveLength(2);
    expect(err.message).toContain("Configuration is invalid (2 problems):");
    expect(err.message).toContain("- JWT_SECRET:");
    expect(err.message).toContain("- PORT:");
  });

  it("uses singular 'problem' for one issue", () => {
    const err = new ConfigError([
      { variable: "DATABASE_URL", message: "DATABASE_URL: is required", code: "required" },
    ]);
    expect(err.message).toContain("Configuration is invalid (1 problem):");
  });
});
