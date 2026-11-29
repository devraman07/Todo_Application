import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  integer,
  index,
  unique,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { users } from "./userSchema.js";

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(sql`now()`),
};

// ─── idempotency_keys ──────────────────────────────────────
export const idempotencyKeys = pgTable("idempotency_keys", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  key: varchar("key", { length: 255 }).notNull(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  endpoint: text("endpoint").notNull(),
  method: text("method").notNull(),
  requestBodyHash: text("request_body_hash"),
  responseStatus: integer("response_status"),
  responseBody: text("response_body"),
  lockedAt: timestamp("locked_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(sql`now()`),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
}, (t) => [
  unique("idempotency_keys_user_key").on(t.userId, t.key),
  index("idx_idempotency_user").on(t.userId),
  index("idx_idempotency_expires").on(t.expiresAt),
]);