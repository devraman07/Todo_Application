import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  integer,
  smallint,
  index,
  check,
  pgEnum,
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

// Task category enum
export const taskCategory = pgEnum("task_category", [
  "work",
  "personal",
  "shopping",
  "health",
  "errands",
  "other",
]);

// Tasks table
export const tasks = pgTable(
  "tasks",
  {
    id: uuid("id")
      .primaryKey()
      .default(sql`gen_random_uuid()`),

    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),

    category: taskCategory("category").notNull().default("other"),

    title: varchar("title", { length: 255 }).notNull(),

    notes: text("notes"),

    priority: smallint("priority").notNull().default(1),

    dueAt: timestamp("due_at", { withTimezone: true }),

    completedAt: timestamp("completed_at", { withTimezone: true }),

    version: integer("version").notNull().default(1),

    ...timestamps,
  },
  (t) => [
    index("idx_tasks_user_category").on(t.userId, t.category),

    index("idx_tasks_open_due")
      .on(t.userId, t.dueAt)
      .where(sql`${t.completedAt} is null`),

    index("idx_tasks_user_completed").on(t.userId, t.completedAt),

    index("idx_tasks_title_search").using(
      "gin",
      sql`to_tsvector('simple', ${t.title})`
    ),

    check("tasks_title_not_blank", sql`length(trim(${t.title})) > 0`),

    check("tasks_notes_max", sql`${t.notes} is null or length(${t.notes}) <= 5000`),

    check("tasks_priority_range", sql`${t.priority} between 0 and 2`),

    check("tasks_version_positive", sql`${t.version} >= 1`),
  ]
);