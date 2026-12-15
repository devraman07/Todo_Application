import { Pool as PgPool } from "pg";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { Pool as NeonPool, neonConfig } from "@neondatabase/serverless";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-serverless";
import ws from "ws";
import * as schema from "../schemas/index.js";
import config from "../config/index.js";

const { url, poolMax, idleTimeoutMs } = config.db;

let db, pool;
if (config.app.isTest) {
  // Local Docker PostgreSQL via TCP (pg + drizzle-orm/node-postgres driver)
  pool = new PgPool({
    connectionString: url,
    max: poolMax,
    idleTimeoutMillis: idleTimeoutMs,
  });

  db = drizzlePg({ client: pool, schema });
} else {
  neonConfig.webSocketConstructor = ws;
  pool = new NeonPool({
    connectionString: url,
    max: poolMax,
    idleTimeoutMillis: idleTimeoutMs,
  });

  db = drizzleNeon({ client: pool, schema });
}

export { db, pool };
