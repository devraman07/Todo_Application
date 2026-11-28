import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/schemas/index.js",
  out: "./drizzle",                       // generated SQL migrations, committed to git
  dbCredentials: {
    url: process.env.DATABASE_URL_DIRECT || process.env.DATABASE_URL, // direct host, not the pooler
  },
  strict: true,
  verbose: true,
});