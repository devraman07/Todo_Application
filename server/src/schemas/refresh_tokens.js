import { pgTable, uuid, text, timestamp, index, unique, inet } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { users } from "./userSchema.js";

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(sql`now()`),
};

// ─── refresh_tokens ──────────────────────────────────────
export const refreshTokens = pgTable("refresh_tokens", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull(),
  familyId: uuid("family_id").notNull(),
  userAgent: text("user_agent"),
  ipAddress: inet("ip_address"),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  replacedByTokenId: uuid("replaced_by_token_id").references(() => refreshTokens.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(sql`now()`),
}, (t) => [
  unique("refresh_tokens_token_hash_key").on(t.tokenHash),
  index("idx_refresh_user").on(t.userId),
  index("idx_refresh_family").on(t.familyId),
  index("idx_refresh_replaced_by").on(t.replacedByTokenId),
]);