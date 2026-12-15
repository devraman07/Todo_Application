/**
 * Error thrown when one or more configuration values are missing or invalid.
 *
 * Carries every problem found (validation never stops at the first one) so a
 * developer can fix all configuration issues in a single edit instead of
 * discovering them one startup at a time.
 *
 * Each issue is `{ variable, message, code }`:
 * - variable: the environment variable name, e.g. "JWT_SECRET"
 * - message:  what is wrong and how to fix it (self-contained, includes the
 *             variable name)
 * - code:     machine-readable origin code (Zod issue code, or "required")
 */
export class ConfigError extends Error {
  /**
   * @param {Array<{ variable: string, message: string, code: string }>} issues
   */
  constructor(issues) {
    const list = Array.isArray(issues) ? issues : [];
    const count = list.length;
    const lines = list.map((issue) => `  - ${issue.variable}: ${issue.message}`);
    super(
      `Configuration is invalid (${count} problem${count === 1 ? "" : "s"}):\n${lines.join("\n")}`
    );
    this.name = "ConfigError";
    this.code = "CONFIG_ERROR";
    this.issues = list;
  }
}
