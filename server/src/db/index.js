import { Pool, neonConfig } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-serverless';
import ws from 'ws';
import * as schema from "../schemas/index.js";
import dotenv from "dotenv";

dotenv.config({ path: "./.env" });

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is not set in db/index.js!');
  process.exit(1);
}

neonConfig.webSocketConstructor = ws; // required on Node 20; not needed on Node 22+

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,   // pooled host
  max: 10,                              // keep small per instance; Neon pooler handles fan-out
  idleTimeoutMillis: 10_000,
});

const db = drizzle({ client: pool, schema });

export { db, pool };