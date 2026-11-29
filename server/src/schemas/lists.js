import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  integer,
  boolean,
  unique,
  uniqueIndex,
  check,
} from "drizzle-orm/pg-core";

import { sql } from "drizzle-orm";
import { users } from "./userSchema.js";

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .default(sql`now()`),

  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .default(sql`now()`),
};

export const lists = pgTable(
  "lists",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),

    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),

    name: varchar("name", { length: 100 }).notNull(),

    isInbox: boolean("is_inbox").notNull().default(false),

    position: integer("position").notNull().default(0),

    ...timestamps,
  },
  (t) => [
    uniqueIndex("lists_user_name_lower_idx").on(t.userId, sql`lower(${t.name})`),

    unique("lists_id_user_id_key").on(t.id, t.userId),

    uniqueIndex("lists_one_inbox")
      .on(t.userId)
      .where(sql`${t.isInbox} = true`),

    check(
      "lists_name_not_blank",
      sql`length(trim(${t.name})) > 0`
    ),
  ]
);