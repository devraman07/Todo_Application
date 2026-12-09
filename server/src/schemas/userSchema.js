import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  unique,
  uniqueIndex,
  pgEnum,
} from "drizzle-orm/pg-core";

import { sql } from "drizzle-orm";

// Task category enum
export const taskCategory = pgEnum("task_category", [
  "work",
  "personal",
  "shopping",
  "health",
  "errands",
  "other",
]);

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .default(sql`now()`),

  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .default(sql`now()`),
};

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),

    email: text("email").notNull(),

    passwordHash: text("password_hash").notNull(),

    displayName: varchar("display_name", { length: 100 }),

    emailVerifiedAt: timestamp("email_verified_at", {
      withTimezone: true,
    }),

    deletedAt: timestamp("deleted_at", { withTimezone: true }),

    ...timestamps,
  },
  (t) => [
    unique("users_email_key").on(t.email),
    uniqueIndex("users_email_lower_idx").on(sql`lower(${t.email})`),
  ]
);