import { drizzle } from "drizzle-orm/neon-http";
import { neon } from "@neondatabase/serverless";
import * as schema from "../schemas/index.js";
import dotenv from "dotenv";

dotenv.config({ path: "./.env" });

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is not set in db/index.js!');
  process.exit(1);
}

const sql = neon(process.env.DATABASE_URL);
const db = drizzle(sql, { schema });

// Test connection
sql`SELECT 1`.then(() => {
  console.log('Database connection test: OK');
}).catch(e => {
  console.error('Database connection test: FAILED', e.message);
});

export { db };