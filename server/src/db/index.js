import dotenv from "dotenv";
import { Pool as PgPool } from "pg";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { Pool as NeonPool, neonConfig } from "@neondatabase/serverless";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-serverless";
import ws from "ws";
import * as schema from "../schemas/index.js";

// Load environment variables based on NODE_ENV.
// In test mode, load .env.test so integration tests target the local
// Docker PostgreSQL (todo_test on port 5433) and never Neon/production.
if (process.env.NODE_ENV === "test") {
  dotenv.config({ path: "./.env.test" });
} else {
  dotenv.config();
}

let db, pool;

if (process.env.NODE_ENV === "test") {
  // Local Docker PostgreSQL via TCP (pg + drizzle-orm/node-postgres driver)
  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL is not set in db/index.js!");
    process.exit(1);
  }

  pool = new PgPool({
    connectionString: process.env.DATABASE_URL,
    max: 10,
    idleTimeoutMillis: 10_000,
  });

  db = drizzlePg({ client: pool, schema });
} else {
  // Neon serverless (WebSocket pooled) for dev/prod — unchanged.
  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL is not set in db/index.js!");
    process.exit(1);
  }

  neonConfig.webSocketConstructor = ws; // required on Node 20; not needed on Node 22+

  pool = new NeonPool({
    connectionString: process.env.DATABASE_URL,
    max: 10,
    idleTimeoutMillis: 10_000,
  });

  db = drizzleNeon({ client: pool, schema });
}

export { db, pool };
